use rekall_kernel::{jstr, Id, RekallError, Result};
use rekall_store::repository::{self as repo, equals_ignore_case};
use rekall_store::{principle, principle_set};
use sea_orm::{ActiveModelTrait, IntoActiveModel};

use crate::principle::rule::title_rules::{clashing, kept, kept_description};
use crate::principle::{PrincipleDraft, PrincipleHome, PrincipleStreamEvent, PrincipleWritten, PrincipleWrittenHome};
use crate::{in_write, load, Ctx, Tx};

/// Writes the one principle a session sends, into a shared set or as a project's own. It never
/// deletes one and never changes which principles a project uses.
#[derive(Clone)]
pub struct PrincipleAuthoringService {
    ctx: Ctx,
}

enum Shelf {
    Set { set: principle_set::Model, created: bool },
    Project { id: Id, anchor: String },
}

impl PrincipleAuthoringService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    /// Creates a missing set. A taken title is a conflict unless the draft replaces it.
    pub async fn write(&self, draft: PrincipleDraft) -> Result<PrincipleWritten> {
        require_body(&draft.body_markdown)?;
        in_write!(&self.ctx, |tx| {
            let shelf = self.shelf_in(&tx, &draft.home).await?;
            let title = kept(Some(&draft.title));
            let held = principles_on(&tx, &shelf).await?;
            let replaced = clashing(&held, &title, None);
            let saved = match replaced {
                Some(existing) if draft.replace => self.rewrite_in(&mut tx, existing, draft.body_markdown).await?,
                Some(existing) => return Err(already_there(existing)),
                None => self.insert_in(&mut tx, &shelf, title, draft.body_markdown).await?,
            };
            Ok::<_, RekallError>(PrincipleWritten {
                title: saved.title,
                replaced: replaced.is_some(),
                body_characters: jstr::len(&saved.body_markdown),
                home: written_home(shelf),
            })
        })
    }

    async fn shelf_in(&self, tx: &Tx, home: &PrincipleHome) -> Result<Shelf> {
        match home {
            PrincipleHome::Set { name, description } => self.set_in(tx, name, description.as_deref()).await,
            PrincipleHome::Project(project_ref) => {
                let project = load::resolve_project(tx.db(), project_ref).await?;
                Ok(Shelf::Project { id: project.id, anchor: project.anchor() })
            }
        }
    }

    async fn set_in(&self, tx: &Tx, name: &str, description: Option<&str>) -> Result<Shelf> {
        let name = kept(Some(name));
        let sets = repo::principle_set::list_oldest_first(tx.db()).await?;
        if let Some(set) = sets.into_iter().find(|set| equals_ignore_case(&set.name, &name)) {
            return Ok(Shelf::Set { set, created: false });
        }
        let now = self.ctx.now();
        let set = principle_set::Model {
            id: Id::random(),
            parent_id: None,
            name,
            description: kept_description(description),
            created_at: now,
            updated_at: now,
        };
        set.validate()?;
        set.clone().into_active_model().insert(tx.db()).await?;
        Ok(Shelf::Set { set, created: true })
    }

    async fn rewrite_in(&self, tx: &mut Tx, before: &principle::Model, body_markdown: String) -> Result<principle::Model> {
        let after = principle::Model { body_markdown, ..before.clone() };
        let saved = repo::update_if_changed(tx.db(), before, after, self.ctx.now()).await?;
        if saved != *before {
            tx.publish(PrincipleStreamEvent { project_id: saved.project_id });
        }
        Ok(saved)
    }

    async fn insert_in(&self, tx: &mut Tx, shelf: &Shelf, title: String, body_markdown: String) -> Result<principle::Model> {
        let (set_id, project_id) = match shelf {
            Shelf::Set { set, .. } => (Some(set.id), None),
            Shelf::Project { id, .. } => (None, Some(*id)),
        };
        let now = self.ctx.now();
        let topic_id = repo::principle_topic::last(tx.db()).await?.id;
        let principle = principle::Model { id: Id::random(), set_id, project_id, topic_id, title, body_markdown, created_at: now, updated_at: now };
        principle.validate()?;
        principle.clone().into_active_model().insert(tx.db()).await?;
        tx.publish(PrincipleStreamEvent { project_id });
        Ok(principle)
    }
}

fn require_body(body_markdown: &str) -> Result<()> {
    if jstr::is_blank(body_markdown) {
        return Err(RekallError::illegal("A principle needs a text."));
    }
    Ok(())
}

async fn principles_on(tx: &Tx, shelf: &Shelf) -> Result<Vec<principle::Model>> {
    match shelf {
        Shelf::Set { set, .. } => repo::principle::list_of_set(tx.db(), set.id).await,
        Shelf::Project { id, .. } => repo::principle::list_of_project(tx.db(), *id).await,
    }
}

fn already_there(existing: &principle::Model) -> RekallError {
    RekallError::conflict(format!(
        "A principle titled '{}' already exists there. Nothing was written: pass `replace` to rewrite it.",
        existing.title
    ))
}

fn written_home(shelf: Shelf) -> PrincipleWrittenHome {
    match shelf {
        Shelf::Set { set, created } => PrincipleWrittenHome::Set { name: set.name, created },
        Shelf::Project { anchor, .. } => PrincipleWrittenHome::Project { anchor },
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/service/principle_authoring_service_tests.rs"]
mod tests;
