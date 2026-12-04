//! A unit of work inside a project. `label` is unique per project and is the anchor; `title` is
//! free text. A task with no checklist (or only draft steps) carries its own review line in
//! `review_state`, `claimed_at` and `accepted_at`. An epic (`kind`) holds no steps
//! and gathers the tasks of its project whose `epic_id` names it.

use rekall_kernel::{Id, Instant, RekallError};
use sea_orm::entity::prelude::*;

use crate::constraints::Violations;
use crate::enums::{TaskKind, TaskStatus, TaskStepState};
use crate::task_key::TaskKey;

pub const TITLE_MAX_CHARACTERS: usize = 200;
pub const DESCRIPTION_MAX_CHARACTERS: usize = 100_000;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "task")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub id: Id,
    pub label: String,
    /// The task's place in its project, counted from 1.
    pub number: i32,
    /// Its project's key, a dash and `number`: what an anchor names and the console shows.
    pub code: String,
    pub title: String,
    pub status: TaskStatus,
    pub description: Option<String>,
    pub review_state: TaskStepState,
    pub claimed_at: Option<Instant>,
    pub review_feedback: Option<String>,
    pub accepted_at: Option<Instant>,
    pub project_id: Id,
    pub tag_id: Option<Id>,
    /// When a deployment graph was laid on the task; a task is laid once.
    pub graph_laid_at: Option<Instant>,
    /// The project's release graph is not laid when the console runs this task.
    pub release_skipped: bool,
    pub kind: TaskKind,
    pub epic_id: Option<Id>,
    /// Started from one line of text; accepted without a review once Claude's wrapup lands.
    pub quick: bool,
    /// Accepted by Rekall, not by a person. Cleared whenever the review line moves again.
    pub auto_accepted: bool,
    /// The git worktree the run queue gave the task; absent means it works in its project's folder.
    pub worktree_folder: Option<String>,
    pub last_work_provider: Option<crate::SessionProvider>,
    /// The work is accepted and uncommitted files in the worktree are all that keeps its branch from being merged.
    pub merge_awaits_clean_worktree: bool,
    /// The issue the project's task manager holds for this task: Jira's key, GitLab's `iid` or GitHub's number.
    pub created_at: Instant,
    pub updated_at: Instant,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(
        belongs_to = "crate::project::Entity",
        from = "Column::ProjectId",
        to = "crate::project::Column::Id",
        on_delete = "Cascade"
    )]
    Project,
    #[sea_orm(
        belongs_to = "crate::tag::Entity",
        from = "Column::TagId",
        to = "crate::tag::Column::Id",
        on_delete = "SetNull"
    )]
    Tag,
    #[sea_orm(has_many = "crate::task_step::Entity")]
    TaskStep,
    #[sea_orm(has_one = "crate::wrapup::Entity")]
    Wrapup,
    #[sea_orm(has_many = "crate::document::Entity")]
    Document,
}

impl Related<crate::project::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Project.def()
    }
}

impl Related<crate::tag::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Tag.def()
    }
}

impl Related<crate::task_step::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::TaskStep.def()
    }
}

impl Related<crate::wrapup::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Wrapup.def()
    }
}

impl Related<crate::document::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Document.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}

/// True while the task has no checklist, only draft steps counting as
/// none. Once a step is past `DRAFT` the checklist is the source of truth and the review columns
/// are ignored.
pub fn review_active<'a>(step_states: impl IntoIterator<Item = &'a TaskStepState>) -> bool {
    step_states.into_iter().all(|state| *state == TaskStepState::Draft)
}

impl Model {
    /// A new task: `TODO`, review line `OPEN`, no moments. Until its project numbers it, its code is its label in capitals.
    pub fn new(label: String, title: String, project_id: Id, now: Instant) -> Self {
        Self {
            id: Id::random(),
            code: label.to_ascii_uppercase(),
            label,
            number: 0,
            title,
            status: TaskStatus::Todo,
            description: None,
            review_state: TaskStepState::Open,
            claimed_at: None,
            review_feedback: None,
            accepted_at: None,
            project_id,
            tag_id: None,
            graph_laid_at: None,
            release_skipped: false,
            kind: TaskKind::Task,
            epic_id: None,
            quick: false,
            auto_accepted: false,
            worktree_folder: None,
            last_work_provider: None,
            merge_awaits_clean_worktree: false,
            created_at: now,
            updated_at: now,
        }
    }

    /// `Task.markReviewState`: move the task-scoped review line. `OPEN` before a run or after a
    /// send back, `RUNNING` during a session, `CLAIMED` once a wrapup lands, `DONE` on accept.
    /// Each move resets the claim and accept moments to match; marking the state
    /// the task is already in changes nothing.
    pub fn mark_review_state(&mut self, next: TaskStepState) {
        if self.review_state == next {
            return;
        }
        self.review_state = next;
        let now = Instant::now();
        self.auto_accepted = false;
        match next {
            TaskStepState::Open | TaskStepState::Running => {
                self.claimed_at = None;
                self.accepted_at = None;
            }
            TaskStepState::Claimed => {
                self.review_feedback = None;
                self.claimed_at = Some(now);
                self.accepted_at = None;
            }
            TaskStepState::Done => {
                if self.claimed_at.is_none() {
                    self.claimed_at = Some(now);
                }
                self.accepted_at = Some(now);
            }
            // DRAFT is a step's state, never the task's.
            TaskStepState::Draft => {}
        }
    }

    /// `DONE` by Rekall's own hand: the review line moves and the task says nobody reviewed it.
    pub fn accept_automatically(&mut self) {
        self.mark_review_state(TaskStepState::Done);
        self.auto_accepted = true;
    }

    /// Where this task's files are: its worktree while it has one, else the project's folder.
    pub fn work_folder<'a>(&'a self, project: &'a crate::project::Model) -> Option<&'a str> {
        self.own_worktree().or_else(|| project.repo_folder.as_deref().filter(|folder| !rekall_kernel::jstr::is_blank(folder)))
    }

    /// The checkout that belongs to this task alone, so whatever is modified there is its work.
    pub fn own_worktree(&self) -> Option<&str> {
        self.worktree_folder.as_deref().filter(|folder| !rekall_kernel::jstr::is_blank(folder))
    }

    pub fn is_epic(&self) -> bool {
        self.kind == TaskKind::Epic
    }

    /// An epic gathers tasks and is never worked itself; `refused` says what it was asked to do.
    pub fn require_workable(&self, refused: &str) -> Result<(), RekallError> {
        if self.is_epic() {
            return Err(RekallError::illegal(format!(
                "'{}' is an epic, and an epic {refused}. Work one of the tasks that belong to it instead.",
                self.code
            )));
        }
        Ok(())
    }

    /// An epic gathers plain tasks of its own project, one level deep: an epic never sits under
    /// another, and a task is never its own epic.
    pub fn require_joinable(&self, epic: &Model) -> Result<(), RekallError> {
        if !epic.is_epic() {
            return Err(RekallError::illegal(format!("'{}' is not an epic, so no task can belong to it.", epic.code)));
        }
        if self.is_epic() {
            return Err(RekallError::illegal("An epic cannot belong to another epic."));
        }
        if epic.id == self.id {
            return Err(RekallError::illegal("A task cannot be its own epic."));
        }
        if epic.project_id != self.project_id {
            return Err(RekallError::illegal(format!(
                "The epic '{}' is in another project. A task belongs to an epic of its own project.",
                epic.code
            )));
        }
        Ok(())
    }

    pub fn anchor(&self) -> String {
        format!("task:{}", self.code)
    }

    pub fn assign_code(&mut self, project_key: &str, number: i32) {
        self.number = number;
        self.code = TaskKey::code(project_key, number);
    }

    pub fn validate(&self) -> Result<(), RekallError> {
        Violations::new("Task")
            .not_blank("label", Some(&self.label))
            .max_length("label", Some(&self.label), 160)
            .slug("label", Some(&self.label))
            .not_blank("code", Some(&self.code))
            .not_blank("title", Some(&self.title))
            .max_length("title", Some(&self.title), TITLE_MAX_CHARACTERS)
            .max_length("description", self.description.as_deref(), DESCRIPTION_MAX_CHARACTERS)
            .finish()
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/task/entity/task_tests.rs"]
mod tests;
