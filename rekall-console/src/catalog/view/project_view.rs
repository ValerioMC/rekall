use rekall_kernel::{Id, Instant};
use rekall_store::ProjectStatus;
use rekall_store::{company, project};

#[derive(Clone, Debug)]
pub struct ProjectView {
    pub id: Id,
    pub label: String,
    pub task_key: String,
    pub title: String,
    pub status: ProjectStatus,
    pub icon: String,
    /// Set when the project has an uploaded picture; changes with every upload.
    pub icon_image_version: Option<Instant>,
    pub description: Option<String>,
    pub blueprint_markdown: Option<String>,
    pub repo_folder: Option<String>,
    pub auto_commit: bool,
    pub main_branch: Option<String>,
    pub pull_request_flow: bool,
    pub knowledge_proposals: bool,
    pub review_session_writes: bool,
    pub auto_approve_steps: bool,
    pub live_preview: bool,
    pub company_id: Id,
    pub company_name: String,
    pub task_count: usize,
    pub anchor: String,
    pub updated_at: Instant,
}

impl ProjectView {
    pub fn of(project: &project::Model, company: &company::Model, task_count: usize, icon_image_version: Option<Instant>) -> Self {
        Self {
            id: project.id,
            label: project.label.clone(),
            task_key: project.task_key.clone(),
            title: project.title.clone(),
            status: project.status,
            icon: project.icon.clone(),
            icon_image_version,
            description: project.description.clone(),
            blueprint_markdown: project.blueprint_markdown.clone(),
            repo_folder: project.repo_folder.clone(),
            auto_commit: project.auto_commit,
            main_branch: project.main_branch.clone(),
            pull_request_flow: project.pull_request_flow,
            knowledge_proposals: project.knowledge_proposals,
            review_session_writes: project.review_session_writes,
            auto_approve_steps: project.auto_approve_steps,
            live_preview: project.live_preview,
            company_id: company.id,
            company_name: company.name.clone(),
            task_count,
            anchor: project.anchor(),
            updated_at: project.updated_at,
        }
    }
}
