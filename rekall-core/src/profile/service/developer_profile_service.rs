use rekall_kernel::{Id, Result};
use rekall_store::developer_profile::{self, ROLE_MAX_CHARACTERS, SECTION_MAX_CHARACTERS};
use rekall_store::repository as repo;

use crate::profile::{DeveloperProfileChange, DeveloperProfileView};
use crate::{in_read, in_write, text_rule, Ctx, Tx};

/// The developer's profile: one row of the database, read as empty until a person saves it.
#[derive(Clone)]
pub struct DeveloperProfileService {
    ctx: Ctx,
}

impl DeveloperProfileService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn read(&self) -> Result<DeveloperProfileView> {
        in_read!(&self.ctx, |tx| self.read_in(&tx).await)
    }

    pub async fn read_in(&self, tx: &Tx) -> Result<DeveloperProfileView> {
        let row = repo::developer_profile::find_current(tx.db()).await?;
        Ok(row.map(DeveloperProfileView::from).unwrap_or_default())
    }

    pub async fn save(&self, change: DeveloperProfileChange) -> Result<DeveloperProfileView> {
        let kept = Self::kept(&change)?;
        let now = self.ctx.now();
        let saved = in_write!(&self.ctx, |tx| {
            let DeveloperProfileView { role, familiar_with, learning, preferences } = kept;
            let Some(before) = repo::developer_profile::find_current(tx.db()).await? else {
                let first = developer_profile::Model { id: Id::random(), role, familiar_with, learning, preferences, created_at: now, updated_at: now };
                return repo::developer_profile::insert(tx.db(), first).await;
            };
            let changed = developer_profile::Model { role, familiar_with, learning, preferences, ..before.clone() };
            repo::update_if_changed(tx.db(), &before, changed, now).await
        })?;
        Ok(DeveloperProfileView::from(saved))
    }

    /// The change stripped and held to its caps; a field left out or blank is kept empty.
    fn kept(change: &DeveloperProfileChange) -> Result<DeveloperProfileView> {
        Ok(DeveloperProfileView {
            role: Self::field(change.role.as_deref(), "role", ROLE_MAX_CHARACTERS)?,
            familiar_with: Self::field(change.familiar_with.as_deref(), "list of what you are familiar with", SECTION_MAX_CHARACTERS)?,
            learning: Self::field(change.learning.as_deref(), "list of what to explain more closely", SECTION_MAX_CHARACTERS)?,
            preferences: Self::field(change.preferences.as_deref(), "description of how to explain", SECTION_MAX_CHARACTERS)?,
        })
    }

    fn field(text: Option<&str>, name: &str, max: usize) -> Result<String> {
        let Some(given) = text_rule::present(text) else { return Ok(String::new()) };
        text_rule::within(given, max, |length| format!("The {name} is at most {max} characters and this one is {length}."))
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/profile/service/developer_profile_service_tests.rs"]
mod tests;
