//! Something worked on over time, inside one company. `label` is unique per company and is the
//! anchor; `title` is free text.

use rekall_kernel::{Id, Instant, RekallError};
use sea_orm::entity::prelude::*;

use crate::constraints::Violations;
use crate::enums::ProjectStatus;
use crate::task_key::TaskKey;

pub const BLUEPRINT_MAX_CHARACTERS: usize = 100_000;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "project")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Id,
    pub label: String,
    /// Two to four capitals, unique across companies: the first half of every task code, as in `RK-12`.
    pub task_key: String,
    pub title: String,
    pub status: ProjectStatus,
    /// A key into the console's fixed project-icon set (see `PROJECT_ICON_KEYS` in the UI); never
    /// validated against that set here, so an icon retired from the UI still renders as a fallback.
    pub icon: String,
    pub description: Option<String>,
    pub blueprint_markdown: Option<String>,
    pub repo_folder: Option<String>,
    /// Whether a session's claim commits the repo folder for it. Meaningful only while
    /// `repo_folder` is a git repository; the catalog clears it otherwise.
    pub auto_commit: bool,
    /// The branch accepted work is merged into and a task's branch starts from; none means the
    /// folder's current branch.
    pub main_branch: Option<String>,
    /// Whether accepted work reaches the main branch through a pull request or merge request
    /// instead of a local merge. Turned on only while the project has a folder, a branch and a
    /// GitHub or GitLab task manager.
    pub pull_request_flow: bool,
    /// Whether a session finishing work on the project proposes what it adds to the knowledge base.
    pub knowledge_proposals: bool,
    /// Whether a page or component a session writes directly waits for a person instead.
    pub review_session_writes: bool,
    /// Whether a step a session claims is approved at once instead of waiting for a person.
    pub auto_approve_steps: bool,
    /// Whether frontend changes on this project use the external browser live preview flow.
    pub live_preview: bool,
    pub company_id: Id,
    pub created_at: Instant,
    pub updated_at: Instant,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "crate::company::Entity",
        from = "Column::CompanyId",
        to = "crate::company::Column::Id",
        on_delete = "Cascade"
    )]
    Company,
    #[sea_orm(has_many = "crate::task::Entity")]
    Task,
}

impl Related<crate::company::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Company.def()
    }
}

impl Related<crate::task::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Task.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

impl Model {
    pub fn anchor(&self) -> String {
        format!("project:{}", self.label)
    }

    pub fn validate(&self) -> Result<(), RekallError> {
        Violations::new("Project")
            .not_blank("label", Some(&self.label))
            .max_length("label", Some(&self.label), 120)
            .slug("label", Some(&self.label))
            .require(TaskKey::is_well_formed(&self.task_key), "taskKey must be 2 to 4 capital letters")
            .not_blank("title", Some(&self.title))
            .max_length("title", Some(&self.title), 200)
            .not_blank("icon", Some(&self.icon))
            .max_length("icon", Some(&self.icon), 40)
            .max_length("repoFolder", self.repo_folder.as_deref(), 1_000)
            .max_length("mainBranch", self.main_branch.as_deref(), 255)
            .max_length("description", self.description.as_deref(), 100_000)
            .max_length("blueprintMarkdown", self.blueprint_markdown.as_deref(), BLUEPRINT_MAX_CHARACTERS)
            .finish()
    }
}
