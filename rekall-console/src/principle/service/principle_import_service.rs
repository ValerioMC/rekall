use std::collections::{BTreeMap, BTreeSet};

use rekall_core::principle::{clashing, PrincipleStreamEvent, ProjectPrincipleService};
use rekall_core::{in_read, in_write, Ctx, Tx};
use rekall_kernel::{Id, Instant, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{principle, principle_set, principle_topic};

use crate::principle::model::followed_choice::FollowedChoice;
use crate::principle::model::imported_source::ImportedSource;
use crate::principle::model::library_snapshot::LibrarySnapshot;
use crate::principle::model::principle_file_entry::PrincipleFileEntry;
use crate::principle::model::principle_owner::PrincipleOwner;
use crate::principle::model::set_principle::SetPrinciple;
use crate::principle::rule::principle_choice_rules::{choice_after, settled, shared_followed};
use crate::principle::rule::principle_file_rules::read_principle_file;
use crate::principle::rule::principle_match_rules::{
    language_source, new_frameworks, new_languages, new_topics, set_named, set_of, state_of, topic_named,
};
use crate::principle::{
    PrincipleAdoptionService, PrincipleCommand, PrincipleFile, PrincipleFileSource, PrincipleFileUse, PrincipleImportCommand, PrincipleImportEntryView,
    PrincipleImportHeldView, PrincipleImportPreviewView, PrincipleImportSourceView, PrincipleImportState, PrincipleImportView, PrincipleService,
    PrincipleSetCommand, PrincipleSetService, PrincipleTopicCommand, PrincipleTopicService,
};

#[derive(Clone)]
pub struct PrincipleImportService {
    ctx: Ctx,
    topics: PrincipleTopicService,
    sets: PrincipleSetService,
    principles: PrincipleService,
    adoption: PrincipleAdoptionService,
}

struct Writing<'a> {
    library: &'a LibrarySnapshot,
    topics: &'a [principle_topic::Model],
    overwrite_ids: &'a [Id],
    started: Instant,
    added: usize,
    rewritten: usize,
    kept: usize,
}

impl PrincipleImportService {
    pub fn new(ctx: Ctx, applying: ProjectPrincipleService) -> Self {
        Self {
            topics: PrincipleTopicService::new(ctx.clone()),
            sets: PrincipleSetService::new(ctx.clone()),
            principles: PrincipleService::new(ctx.clone()),
            adoption: PrincipleAdoptionService::new(ctx.clone(), applying),
            ctx,
        }
    }

    pub async fn preview(&self, project_id: Id, file: &str) -> Result<PrincipleImportPreviewView> {
        let file = read_principle_file(file)?;
        in_read!(&self.ctx, |tx| {
            repo::project::require(tx.db(), project_id).await?;
            let library = library_in(&tx, project_id).await?;
            preview_in(&tx, project_id, &file, &library).await
        })
    }

    pub async fn import(&self, project_id: Id, command: PrincipleImportCommand) -> Result<PrincipleImportView> {
        let file = read_principle_file(&command.file)?;
        in_write!(&self.ctx, |tx| {
            repo::project::require(tx.db(), project_id).await?;
            let library = library_in(&tx, project_id).await?;
            let topics = self.topics_in(&tx, &file, &library).await?;
            let sets = self.sets_in(&tx, &file, &library).await?;
            let mut writing = Writing::new(&library, &topics, &command.overwrite_ids, self.ctx.now());
            let sources = self.sources_in(&tx, &file, &sets, &mut writing).await?;
            if writing.wrote() || topics.len() > library.topics.len() || sets.len() > library.sets.len() {
                tx.publish(PrincipleStreamEvent { project_id: None });
            }
            for own in &file.own {
                self.write_in(&tx, PrincipleOwner::Project(project_id), own.entry(), &mut writing).await?;
            }
            let choice = choice_after(&library, &sources);
            let principles = self.adoption.replace_in(&tx, project_id, choice.into()).await?;
            tx.publish(PrincipleStreamEvent { project_id: Some(project_id) });
            Ok::<_, RekallError>(PrincipleImportView { added: writing.added, rewritten: writing.rewritten, kept: writing.kept, principles })
        })
    }

    async fn topics_in(&self, tx: &Tx, file: &PrincipleFile, library: &LibrarySnapshot) -> Result<Vec<principle_topic::Model>> {
        let mut topics = library.topics.clone();
        for topic in new_topics(file, &library.topics) {
            let command = PrincipleTopicCommand { name: Some(topic.name.clone()), hint: topic.hint.clone() };
            topics.push(self.topics.create_in(tx, command).await?);
        }
        Ok(topics)
    }

    async fn sets_in(&self, tx: &Tx, file: &PrincipleFile, library: &LibrarySnapshot) -> Result<Vec<principle_set::Model>> {
        let mut sets = library.sets.clone();
        for language in new_languages(file, &library.sets) {
            let source = language_source(file, language);
            let command = PrincipleSetCommand {
                name: Some(language.to_string()),
                description: source.and_then(|source| source.description.clone()),
                file_patterns: source.and_then(|source| source.file_patterns.clone()),
                ..Default::default()
            };
            sets.push(self.sets.create_in(tx, command).await?);
        }
        for source in &file.sources {
            if set_of(&sets, source).is_some() {
                continue;
            }
            let parent_id = set_named(&sets, None, &source.language).map(|language| language.id);
            let command = PrincipleSetCommand {
                name: source.framework.clone(),
                description: source.description.clone(),
                parent_id,
                file_patterns: source.file_patterns.clone(),
                package_names: source.package_names.clone(),
            };
            sets.push(self.sets.create_in(tx, command).await?);
        }
        Ok(sets)
    }

    async fn sources_in(
        &self,
        tx: &Tx,
        file: &PrincipleFile,
        sets: &[principle_set::Model],
        writing: &mut Writing<'_>,
    ) -> Result<Vec<ImportedSource>> {
        let mut sources = Vec::new();
        for source in &file.sources {
            let set = set_of(sets, source).expect("every language and framework of the file was just found or created");
            let mut imported = ImportedSource::new(set.id, source.usage);
            for principle in &source.principles {
                let id = self.write_in(tx, PrincipleOwner::Set(set.id), principle.entry(), writing).await?;
                imported.take(id, principle.left_out);
            }
            sources.push(imported);
        }
        Ok(sources)
    }

    async fn write_in(&self, tx: &Tx, owner: PrincipleOwner, entry: PrincipleFileEntry<'_>, writing: &mut Writing<'_>) -> Result<Id> {
        let topic_id = topic_named(writing.topics, entry.topic).map(|topic| topic.id);
        let body_markdown = Some(entry.body_markdown.to_string());
        let Some(held) = clashing(writing.library.held_by(owner), entry.title, None) else {
            let command = PrincipleCommand { title: Some(entry.title.to_string()), body_markdown, topic_id, set_id: None };
            let created = self.principles.insert_in(tx, owner, command, writing.next_instant()).await?;
            writing.added += 1;
            return Ok(created.id);
        };
        let differs = state_of(entry, Some(held), writing.topics) == PrincipleImportState::Different;
        if differs && writing.overwrite_ids.contains(&held.id) {
            self.principles.update_in(tx, held, PrincipleCommand { body_markdown, topic_id, ..Default::default() }).await?;
            writing.rewritten += 1;
        } else {
            writing.kept += 1;
        }
        Ok(held.id)
    }
}

impl<'a> Writing<'a> {
    fn new(library: &'a LibrarySnapshot, topics: &'a [principle_topic::Model], overwrite_ids: &'a [Id], started: Instant) -> Self {
        Self { library, topics, overwrite_ids, started, added: 0, rewritten: 0, kept: 0 }
    }

    fn wrote(&self) -> bool {
        self.added + self.rewritten > 0
    }

    fn next_instant(&self) -> Instant {
        self.started.plus_micros(self.added as i64)
    }
}

async fn library_in(tx: &Tx, project_id: Id) -> Result<LibrarySnapshot> {
    let sets = repo::principle_set::list_oldest_first(tx.db()).await?;
    let mut shared = BTreeMap::new();
    for set in &sets {
        shared.insert(set.id, repo::principle::list_of_set(tx.db(), set.id).await?);
    }
    let mut library = LibrarySnapshot {
        topics: repo::principle_topic::list_in_order(tx.db()).await?,
        own: repo::principle::list_of_project(tx.db(), project_id).await?,
        choice: FollowedChoice::default(),
        sets,
        shared,
    };
    library.choice = choice_in(tx, project_id, &library).await?;
    Ok(library)
}

async fn choice_in(tx: &Tx, project_id: Id, library: &LibrarySnapshot) -> Result<FollowedChoice> {
    let picked = repo::project_principle::principle_ids_of_project(tx.db(), project_id).await?;
    let left_out = repo::project_principle_exclusion::principle_ids_of_project(tx.db(), project_id).await?;
    let among = |ids: &[Id]| -> BTreeSet<SetPrinciple> { library.shared_principles().filter(|principle| ids.contains(&principle.principle_id)).collect() };
    Ok(FollowedChoice {
        whole: repo::project_principle_set::set_ids_of_project(tx.db(), project_id).await?.into_iter().collect(),
        picked: among(&picked),
        left_out: among(&left_out),
    })
}

async fn preview_in(tx: &Tx, project_id: Id, file: &PrincipleFile, library: &LibrarySnapshot) -> Result<PrincipleImportPreviewView> {
    let planned: Vec<ImportedSource> = file.sources.iter().map(|source| planned_source(source, library)).collect();
    let after = choice_after(library, &planned);
    let mut sources = Vec::new();
    for source in &file.sources {
        sources.push(source_view(tx, project_id, source, library, &after).await?);
    }
    let mut own = Vec::new();
    for principle in &file.own {
        let held = clashing(&library.own, &principle.title, None);
        own.push(entry_view(tx, project_id, principle.entry(), held, library).await?);
    }
    let added_own = own.iter().filter(|entry| entry.state == PrincipleImportState::New).count();
    Ok(PrincipleImportPreviewView {
        project_title: file.project.title.clone(),
        new_languages: new_languages(file, &library.sets).into_iter().map(str::to_string).collect(),
        new_frameworks: new_frameworks(file, &library.sets).into_iter().map(str::to_string).collect(),
        new_topics: new_topics(file, &library.topics).into_iter().map(|topic| topic.name.clone()).collect(),
        principles_after: library.own.len() + added_own + shared_followed(library, &planned, &after),
        changes_choice: after != settled(library.choice.clone()),
        sources,
        own,
    })
}

fn planned_source(source: &PrincipleFileSource, library: &LibrarySnapshot) -> ImportedSource {
    let set_id = set_of(&library.sets, source).map_or_else(Id::random, |set| set.id);
    let held = library.held_by(PrincipleOwner::Set(set_id));
    let mut planned = ImportedSource::new(set_id, source.usage);
    for principle in &source.principles {
        let id = clashing(held, &principle.title, None).map_or_else(Id::random, |held| held.id);
        planned.take(id, principle.left_out);
    }
    planned
}

async fn source_view(
    tx: &Tx,
    project_id: Id,
    source: &PrincipleFileSource,
    library: &LibrarySnapshot,
    after: &FollowedChoice,
) -> Result<PrincipleImportSourceView> {
    let set = set_of(&library.sets, source);
    let held = set.map(|set| library.held_by(PrincipleOwner::Set(set.id))).unwrap_or_default();
    let mut principles = Vec::new();
    for principle in &source.principles {
        let here = clashing(held, &principle.title, None);
        let entry = entry_view(tx, project_id, principle.entry(), here, library).await?;
        principles.push(PrincipleImportEntryView { left_out: principle.left_out, ..entry });
    }
    Ok(PrincipleImportSourceView {
        language: source.language.clone(),
        framework: source.framework.clone(),
        usage: source.usage,
        applying_beyond_file: applying_beyond_file(source, held, after),
        principles,
    })
}

fn applying_beyond_file(source: &PrincipleFileSource, held: &[principle::Model], after: &FollowedChoice) -> usize {
    if source.usage == PrincipleFileUse::Chosen {
        return 0;
    }
    let in_file: BTreeSet<Id> = source.principles.iter().filter_map(|principle| clashing(held, &principle.title, None)).map(|held| held.id).collect();
    held.iter()
        .filter(|principle| !in_file.contains(&principle.id))
        .filter_map(|principle| principle.set_id.map(|set_id| SetPrinciple { set_id, principle_id: principle.id }))
        .filter(|principle| after.follows(principle))
        .count()
}

async fn entry_view(
    tx: &Tx,
    project_id: Id,
    entry: PrincipleFileEntry<'_>,
    held: Option<&principle::Model>,
    library: &LibrarySnapshot,
) -> Result<PrincipleImportEntryView> {
    let held_view = match held {
        Some(held) => Some(held_view(tx, project_id, held).await?),
        None => None,
    };
    Ok(PrincipleImportEntryView {
        topic: entry.topic.to_string(),
        title: entry.title.to_string(),
        body_markdown: entry.body_markdown.to_string(),
        state: state_of(entry, held, &library.topics),
        left_out: false,
        held: held_view,
    })
}

async fn held_view(tx: &Tx, project_id: Id, held: &principle::Model) -> Result<PrincipleImportHeldView> {
    let mut projects = repo::project_principle::projects_using(tx.db(), held).await?;
    projects.retain(|project| project.id != project_id);
    projects.sort_by_cached_key(|project| (project.title.to_lowercase(), project.id));
    Ok(PrincipleImportHeldView {
        id: held.id,
        topic: repo::principle_topic::require(tx.db(), held.topic_id).await?.name,
        body_markdown: held.body_markdown.clone(),
        other_projects: projects.into_iter().map(|project| project.title).collect(),
    })
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/service/principle_import_service_tests.rs"]
mod tests;
