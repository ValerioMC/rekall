use rekall_kernel::{jstr, Id, RekallError, Result};
use rekall_store::repository::{self as repo, equals_ignore_case};
use rekall_store::{principle, principle_set};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use crate::principle::rule::title_rules::{clashing, kept, kept_description};
use crate::principle::rule::topic_rules::topic_named;
use crate::principle::rule::known_recognition::known_by_name;
use crate::principle::rule::recognition_rules::stored_lines;
use crate::principle::{PrincipleDraft, PrincipleHome, PrincipleStreamEvent, PrincipleWritten, PrincipleWrittenHome};
use crate::{in_write, load, Ctx, Tx};

/// Writes the one principle a session sends, under a language or framework or as a project's own.
/// It never deletes one, creates no topic and never changes which principles a project uses.
#[derive(Clone)]
pub struct PrincipleAuthoringService {
    ctx: Ctx,
}

struct Shelf {
    owner: Owner,
    home: PrincipleWrittenHome,
}

#[derive(Clone, Copy)]
enum Owner {
    Set(Id),
    Project(Id),
}

impl PrincipleAuthoringService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    /// Creates a missing language or framework. A taken title is a conflict unless the draft
    /// replaces it, which also moves the principle to the draft's topic.
    pub async fn write(&self, draft: PrincipleDraft) -> Result<PrincipleWritten> {
        require_body(&draft.body_markdown)?;
        in_write!(&self.ctx, |tx| {
            let topics = repo::principle_topic::list_in_order(tx.db()).await?;
            let topic = topic_named(&topics, &draft.topic)?;
            let shelf = self.shelf_in(&tx, &draft.home).await?;
            let title = kept(Some(&draft.title));
            let held = principles_on(&tx, shelf.owner).await?;
            let replaced = clashing(&held, &title, None);
            let saved = match replaced {
                Some(existing) if draft.replace => {
                    let after = principle::Model { body_markdown: draft.body_markdown, topic_id: topic.id, ..existing.clone() };
                    self.rewrite_in(&mut tx, existing, after).await?
                }
                Some(existing) => return Err(already_there(existing)),
                None => self.insert_in(&mut tx, shelf.owner, topic.id, title, draft.body_markdown).await?,
            };
            Ok::<_, RekallError>(PrincipleWritten {
                title: saved.title,
                topic: topic.name.clone(),
                replaced: replaced.is_some(),
                body_characters: jstr::len(&saved.body_markdown),
                home: shelf.home,
            })
        })
    }

    async fn shelf_in(&self, tx: &Tx, home: &PrincipleHome) -> Result<Shelf> {
        match home {
            PrincipleHome::Set { language, framework, description } => {
                self.set_in(tx, language, framework.as_deref(), description.as_deref()).await
            }
            PrincipleHome::Project(project_ref) => {
                let project = load::resolve_project(tx.db(), project_ref).await?;
                let home = PrincipleWrittenHome::Project { anchor: project.anchor() };
                Ok(Shelf { owner: Owner::Project(project.id), home })
            }
        }
    }

    async fn set_in(&self, tx: &Tx, language: &str, framework: Option<&str>, description: Option<&str>) -> Result<Shelf> {
        let of_language = description.filter(|_| framework.is_none());
        let (language, new_language) = self.found_or_created(tx, None, language, of_language).await?;
        if language.general {
            return general_shelf(&language, framework);
        }
        let Some(framework) = framework else {
            let home = PrincipleWrittenHome::Set { language: language.name, framework: None, new_language, new_framework: false };
            return Ok(Shelf { owner: Owner::Set(language.id), home });
        };
        let (framework, new_framework) = self.found_or_created(tx, Some(&language), framework, description).await?;
        let home = PrincipleWrittenHome::Set { language: language.name, framework: Some(framework.name), new_language, new_framework };
        Ok(Shelf { owner: Owner::Set(framework.id), home })
    }

    async fn found_or_created(
        &self,
        tx: &Tx,
        language: Option<&principle_set::Model>,
        name: &str,
        description: Option<&str>,
    ) -> Result<(principle_set::Model, bool)> {
        let parent_id = language.map(|language| language.id);
        let name = kept(Some(name));
        let sets = repo::principle_set::list_oldest_first(tx.db()).await?;
        if let Some(set) = sets.into_iter().find(|set| set.parent_id == parent_id && equals_ignore_case(&set.name, &name)) {
            return Ok((set, false));
        }
        let now = self.ctx.now();
        let known = known_by_name(language.map(|language| language.name.as_str()), &name);
        let set = principle_set::Model {
            id: Id::random(),
            parent_id,
            name,
            description: kept_description(description),
            general: false,
            file_patterns: stored_lines(&known.file_patterns),
            package_names: stored_lines(&known.package_names),
            created_at: now,
            updated_at: now,
        };
        set.validate()?;
        set.clone().into_active_model().insert(tx.db()).await?;
        Ok((set, true))
    }

    async fn rewrite_in(&self, tx: &mut Tx, before: &principle::Model, after: principle::Model) -> Result<principle::Model> {
        let saved = repo::update_if_changed(tx.db(), before, after, self.ctx.now()).await?;
        if saved != *before {
            tx.publish(PrincipleStreamEvent { project_id: saved.project_id });
        }
        Ok(saved)
    }

    async fn insert_in(
        &self,
        tx: &mut Tx,
        owner: Owner,
        topic_id: Id,
        title: String,
        body_markdown: String,
    ) -> Result<principle::Model> {
        let (set_id, project_id) = match owner {
            Owner::Set(id) => (Some(id), None),
            Owner::Project(id) => (None, Some(id)),
        };
        let now = self.ctx.now();
        let principle = principle::Model { id: Id::random(), set_id, project_id, topic_id, title, body_markdown, created_at: now, updated_at: now };
        principle.validate()?;
        principle.clone().into_active_model().insert(tx.db()).await?;
        tx.publish(PrincipleStreamEvent { project_id });
        Ok(principle)
    }
}

fn general_shelf(general: &principle_set::Model, framework: Option<&str>) -> Result<Shelf> {
    if framework.is_some() {
        return Err(RekallError::illegal(
            "General holds no frameworks, so nothing was written. Leave out `framework` for a rule that holds in any language, \
or pass the `language` the framework belongs to.",
        ));
    }
    Ok(Shelf { owner: Owner::Set(general.id), home: PrincipleWrittenHome::General })
}

fn require_body(body_markdown: &str) -> Result<()> {
    if jstr::is_blank(body_markdown) {
        return Err(RekallError::illegal("A principle needs a text."));
    }
    Ok(())
}

async fn principles_on(tx: &Tx, owner: Owner) -> Result<Vec<principle::Model>> {
    match owner {
        Owner::Set(id) => repo::principle::list_of_set(tx.db(), id).await,
        Owner::Project(id) => repo::principle::list_of_project(tx.db(), id).await,
    }
}

fn already_there(existing: &principle::Model) -> RekallError {
    RekallError::conflict(format!(
        "A principle titled '{}' already exists there. Nothing was written: pass `replace` to rewrite it.",
        existing.title
    ))
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/service/principle_authoring_service_tests.rs"]
mod tests;
