use std::collections::BTreeSet;

use rekall_core::principle::{in_topic_order, library_order, PrincipleView, Recognition};
use rekall_core::{in_read, Ctx, Tx};
use rekall_kernel::{Id, InternalFailure, RekallError, Result};
use rekall_store::repository as repo;
use rekall_store::{principle_set, principle_topic};

use crate::principle::{
    PrincipleFile, PrincipleFileDownload, PrincipleFileOwn, PrincipleFilePrinciple, PrincipleFileProject, PrincipleFileSource, PrincipleFileTopic,
    PrincipleFileUse,
};

#[derive(Clone)]
pub struct PrincipleExportService {
    ctx: Ctx,
}

impl PrincipleExportService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn export(&self, project_id: Id) -> Result<PrincipleFileDownload> {
        let file = in_read!(&self.ctx, |tx| file_in(&tx, project_id).await)?;
        let text = serde_json::to_string_pretty(&file).map_err(|failure| RekallError::internal(InternalFailure::Encoding, failure))?;
        Ok(PrincipleFileDownload { file_name: format!("{}-principles.json", file.project.label), text })
    }
}

async fn file_in(tx: &Tx, project_id: Id) -> Result<PrincipleFile> {
    let project = repo::project::require(tx.db(), project_id).await?;
    let topics = repo::principle_topic::list_in_order(tx.db()).await?;
    let sources = sources_in(tx, project_id, &topics).await?;
    let own = own_in(tx, project_id, &topics).await?;
    if sources.is_empty() && own.is_empty() {
        return Err(RekallError::conflict(format!("'{}' follows no principle yet, so there is nothing to export.", project.title)));
    }
    Ok(PrincipleFile {
        format: PrincipleFile::FORMAT.to_string(),
        version: PrincipleFile::VERSION,
        project: PrincipleFileProject { label: project.label, title: project.title },
        topics: topics_used(topics, &sources, &own),
        sources,
        own,
    })
}

async fn sources_in(tx: &Tx, project_id: Id, topics: &[principle_topic::Model]) -> Result<Vec<PrincipleFileSource>> {
    let sets = library_order(repo::principle_set::list_oldest_first(tx.db()).await?);
    let whole = repo::project_principle_set::set_ids_of_project(tx.db(), project_id).await?;
    let left_out = repo::project_principle_exclusion::principle_ids_of_project(tx.db(), project_id).await?;
    let picked = repo::principle::list_picked(tx.db(), project_id).await?;
    let mut sources = Vec::new();
    for set in &sets {
        if whole.contains(&set.id) {
            let held = repo::principle::list_of_set(tx.db(), set.id).await?;
            let principles = in_topic_order(topics, held.iter())?;
            sources.push(source(set, &sets, PrincipleFileUse::Whole, principles, &left_out));
            continue;
        }
        let principles = in_topic_order(topics, picked.iter().filter(|principle| principle.set_id == Some(set.id)))?;
        if !principles.is_empty() {
            sources.push(source(set, &sets, PrincipleFileUse::Chosen, principles, &[]));
        }
    }
    Ok(sources)
}

async fn own_in(tx: &Tx, project_id: Id, topics: &[principle_topic::Model]) -> Result<Vec<PrincipleFileOwn>> {
    let own = repo::principle::list_of_project(tx.db(), project_id).await?;
    let own = in_topic_order(topics, own.iter())?;
    Ok(own.into_iter().map(|principle| PrincipleFileOwn { topic: principle.topic, title: principle.title, body_markdown: principle.body_markdown }).collect())
}

fn source(
    set: &principle_set::Model,
    sets: &[principle_set::Model],
    usage: PrincipleFileUse,
    principles: Vec<PrincipleView>,
    left_out: &[Id],
) -> PrincipleFileSource {
    let language = sets.iter().find(|other| Some(other.id) == set.parent_id);
    let recognition = Recognition::of(set);
    PrincipleFileSource {
        language: language.unwrap_or(set).name.clone(),
        framework: language.map(|_| set.name.clone()),
        description: set.description.clone(),
        file_patterns: (!set.general).then_some(recognition.file_patterns),
        package_names: language.map(|_| recognition.package_names),
        usage,
        principles: principles.into_iter().map(|principle| shared(principle, left_out)).collect(),
    }
}

fn shared(principle: PrincipleView, left_out: &[Id]) -> PrincipleFilePrinciple {
    PrincipleFilePrinciple {
        left_out: left_out.contains(&principle.id),
        topic: principle.topic,
        title: principle.title,
        body_markdown: principle.body_markdown,
    }
}

fn topics_used(topics: Vec<principle_topic::Model>, sources: &[PrincipleFileSource], own: &[PrincipleFileOwn]) -> Vec<PrincipleFileTopic> {
    let of_sources = sources.iter().flat_map(|source| &source.principles).map(|principle| principle.topic.as_str());
    let used: BTreeSet<&str> = of_sources.chain(own.iter().map(|principle| principle.topic.as_str())).collect();
    topics
        .into_iter()
        .filter(|topic| used.contains(topic.name.as_str()))
        .map(|topic| PrincipleFileTopic { name: topic.name, hint: topic.hint })
        .collect()
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/service/principle_export_service_tests.rs"]
mod tests;
