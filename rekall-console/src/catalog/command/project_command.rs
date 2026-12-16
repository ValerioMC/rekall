use rekall_kernel::Id;
use rekall_store::ProjectStatus;

#[derive(Clone, Debug, Default)]
pub struct ProjectCommand {
    pub label: Option<String>,
    pub task_key: Option<String>,
    pub title: Option<String>,
    pub status: Option<ProjectStatus>,
    pub icon: Option<String>,
    pub description: Option<String>,
    pub blueprint_markdown: Option<String>,
    pub repo_folder: Option<String>,
    pub auto_commit: Option<bool>,
    pub main_branch: Option<String>,
    pub pull_request_flow: Option<bool>,
    pub knowledge_proposals: Option<bool>,
    pub review_session_writes: Option<bool>,
    pub auto_approve_steps: Option<bool>,
    pub live_preview: Option<bool>,
    pub company_id: Option<Id>,
}
