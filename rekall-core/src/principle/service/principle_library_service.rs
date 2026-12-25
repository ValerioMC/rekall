use rekall_kernel::{RekallError, Result};
use rekall_store::repository::{self as repo, equals_ignore_case};
use rekall_store::{principle_set, principle_topic};

use crate::principle::rule::library_order::library_order;
use crate::principle::rule::title_rules::kept;
use crate::principle::rule::topic_rules::in_topic_order;
use crate::principle::{PrincipleGroupView, PrincipleTopicView, ProjectPrincipleService, SharedPrincipleSetView};
use crate::{in_read, load, Ctx, ProjectRef, Tx};

/// What a session reads of the principles: the topics, the library, and what applies to a project.
#[derive(Clone)]
pub struct PrincipleLibraryService {
    ctx: Ctx,
    applying: ProjectPrincipleService,
}

impl PrincipleLibraryService {
    pub fn new(ctx: Ctx, applying: ProjectPrincipleService) -> Self {
        Self { ctx, applying }
    }

    pub async fn topics(&self) -> Result<Vec<PrincipleTopicView>> {
        in_read!(&self.ctx, |tx| {
            let topics = repo::principle_topic::list_in_order(tx.db()).await?;
            Ok::<_, RekallError>(topics.iter().map(PrincipleTopicView::of).collect())
        })
    }

    pub async fn sets(&self) -> Result<Vec<SharedPrincipleSetView>> {
        in_read!(&self.ctx, |tx| {
            let topics = repo::principle_topic::list_in_order(tx.db()).await?;
            let sets = library_order(repo::principle_set::list_oldest_first(tx.db()).await?);
            let mut library = Vec::new();
            for set in &sets {
                library.push(view_of(&tx, set, &sets, &topics).await?);
            }
            Ok::<_, RekallError>(library)
        })
    }

    /// The language of that name, or its framework of that name, ignoring case; or a 404 listing
    /// the names there are.
    pub async fn set(&self, language: &str, framework: Option<&str>) -> Result<SharedPrincipleSetView> {
        in_read!(&self.ctx, |tx| {
            let topics = repo::principle_topic::list_in_order(tx.db()).await?;
            let sets = library_order(repo::principle_set::list_oldest_first(tx.db()).await?);
            let found = find(&sets, language, framework)?;
            view_of(&tx, found, &sets, &topics).await
        })
    }

    pub async fn applying_to(&self, project_ref: &ProjectRef) -> Result<Vec<PrincipleGroupView>> {
        in_read!(&self.ctx, |tx| {
            let project = load::resolve_project(tx.db(), project_ref).await?;
            self.applying.of_project_in(&tx, project.id).await
        })
    }
}

fn find<'a>(sets: &'a [principle_set::Model], language: &str, framework: Option<&str>) -> Result<&'a principle_set::Model> {
    let wanted = kept(Some(language));
    let languages = sets.iter().filter(|set| set.parent_id.is_none());
    let Some(language) = languages.clone().find(|set| equals_ignore_case(&set.name, &wanted)) else {
        return Err(no_such_language(&wanted, &names(languages.filter(|set| !set.general))));
    };
    let Some(framework) = framework else {
        return Ok(language);
    };
    if language.general {
        return Err(RekallError::unknown_anchor("General holds no frameworks. Leave out `framework` to read it, or pass the `language` the framework belongs to."));
    }
    let wanted = kept(Some(framework));
    let frameworks = sets.iter().filter(|set| set.parent_id == Some(language.id));
    frameworks
        .clone()
        .find(|set| equals_ignore_case(&set.name, &wanted))
        .ok_or_else(|| no_such_framework(&wanted, &language.name, &names(frameworks)))
}

fn names<'a>(sets: impl Iterator<Item = &'a principle_set::Model>) -> Vec<&'a str> {
    sets.map(|set| set.name.as_str()).collect()
}

fn no_such_language(wanted: &str, names: &[&str]) -> RekallError {
    let held = if names.is_empty() { "There are no languages yet, only General".to_string() } else { format!("Besides General, the languages are: {}", names.join(", ")) };
    RekallError::unknown_anchor(format!("No language named '{wanted}'. {held}."))
}

fn no_such_framework(wanted: &str, language: &str, names: &[&str]) -> RekallError {
    let held = if names.is_empty() { "It has no frameworks yet".to_string() } else { format!("Its frameworks are: {}", names.join(", ")) };
    RekallError::unknown_anchor(format!("'{language}' has no framework named '{wanted}'. {held}."))
}

async fn view_of(
    tx: &Tx,
    set: &principle_set::Model,
    sets: &[principle_set::Model],
    topics: &[principle_topic::Model],
) -> Result<SharedPrincipleSetView> {
    let principles = in_topic_order(topics, repo::principle::list_of_set(tx.db(), set.id).await?.iter())?;
    let language = sets.iter().find(|other| Some(other.id) == set.parent_id).map(|other| other.name.clone());
    Ok(SharedPrincipleSetView { name: set.name.clone(), language, description: set.description.clone(), principles })
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/service/principle_library_service_tests.rs"]
mod tests;
