use rekall_kernel::{Id, Instant, Result};
use rekall_store::step_pass::StepPass;
use rekall_store::task_step;
use rekall_store::{SessionProvider, TaskStepState};
use serde::Serialize;

use crate::step::{StepFlowRows, StepLinkView, StepSetNames, StepVisitView};

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskStepView {
    pub id: Id,
    pub task_id: Id,
    pub title: String,
    /// What the step is for, explained to the developer; never sent in a working session's checklist.
    pub guide_markdown: Option<String>,
    pub body_markdown: Option<String>,
    pub state: TaskStepState,
    pub done: bool,
    pub running_at: Option<Instant>,
    pub claimed_at: Option<Instant>,
    pub done_at: Option<Instant>,
    pub position: i32,
    /// Where the step was dragged to on the flow canvas, in canvas pixels.
    pub flow_x: Option<i32>,
    pub flow_y: Option<i32>,
    /// How many times the flow may enter the step; `None` sets no limit.
    pub max_visits: Option<i32>,
    /// Whether the step opens a fresh session; false joins the one the step before it ran in.
    pub starts_session: bool,
    pub principles: Vec<String>,
    /// The provider of the session this step opens; empty on a step that only joins one.
    pub session_provider: Option<SessionProvider>,
    /// The company connection the step reaches, carried over from a deployment graph.
    pub connection_id: Option<Id>,
    /// The passes it was sent back from, oldest first; empty for a step on its first pass.
    pub passes: Vec<StepPass>,
    /// The routes leaving this step; a task whose steps carry any is a flow.
    pub links: Vec<StepLinkView>,
    /// Every entry of the flow into this step, oldest first; the open one is where it stands.
    pub visits: Vec<StepVisitView>,
    pub created_at: Instant,
    pub updated_at: Instant,
}

impl TaskStepView {
    pub fn of(step: &task_step::Model, flow: &StepFlowRows, named: &StepSetNames) -> Result<Self> {
        Ok(Self {
            id: step.id,
            task_id: step.task_id,
            title: step.title.clone(),
            guide_markdown: step.guide_markdown.clone(),
            body_markdown: step.body_markdown.clone(),
            state: step.state,
            done: step.is_done(),
            running_at: step.running_at,
            claimed_at: step.claimed_at,
            done_at: step.done_at,
            position: step.position,
            flow_x: step.flow_x,
            flow_y: step.flow_y,
            max_visits: step.max_visits,
            starts_session: step.starts_session,
            principles: named.of_step(step.id),
            session_provider: step.session_provider,
            connection_id: step.connection_id,
            passes: step.passes()?,
            links: flow.links_from(step.id).map(StepLinkView::of).collect(),
            visits: flow.visits_of(step.id).map(StepVisitView::of).collect(),
            created_at: step.created_at,
            updated_at: step.updated_at,
        })
    }

    pub fn completed_at(&self) -> Option<Instant> {
        self.claimed_at.or(self.done_at)
    }

    /// How many times the flow has entered the step, against its budget when it has one: `visit 2 of 3`.
    pub fn visit_label(&self) -> String {
        match self.max_visits {
            Some(max) => format!("visit {} of {max}", self.visits.len()),
            None => format!("visit {}", self.visits.len()),
        }
    }

    /// Whether the flow stands on this step now.
    pub fn is_current(&self) -> bool {
        self.visits.iter().any(StepVisitView::is_open)
    }
}

/// Where an unstarted flow begins: the first released step that carries a route and is not
/// finished. Finished steps before it are history a replan kept, routes included, and are not walked.
pub fn flow_entry<'a>(steps: impl IntoIterator<Item = &'a TaskStepView>) -> Option<&'a TaskStepView> {
    steps.into_iter().filter(|step| !step.state.draft() && !step.state.complete()).find(|step| !step.links.is_empty())
}
