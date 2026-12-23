use crate::component::ProjectComponentView;
use crate::connection::ConnectionView;
use crate::decision::DecisionView;
use crate::deviation::DeviationView;
use crate::feedback::FeedbackView;
use crate::preview::MockupReviewView;
use crate::principle::PrincipleGroupView;
use crate::step::TaskStepView;
use crate::task::TaskReferenceView;
use crate::wrapup::{Freshness, WrapupView};

use crate::context::{ContextCommitView, ContextDiagramView, ContextSkillView, DocumentView, StepConnectionView};

/// One record of a loaded context, materialised so it renders with no database behind it.
///
/// `fields` keeps the order the fields were added in, so a context renders the same way every time.
#[derive(Clone, Debug, Default)]
pub struct ContextRecord {
    pub kind: String,
    pub label: String,
    pub anchor: String,
    pub fields: Vec<(String, String)>,
    pub references: Vec<ContextRecord>,
    pub related: Vec<String>,
    pub documents: Vec<DocumentView>,
    /// Where the task's work departed from its plan, by step; apart from the notes.
    pub deviations: Vec<DeviationView>,
    /// What was settled about the task before it runs: its own decisions, then each step's.
    pub decisions: Vec<DecisionView>,
    /// The task's thread: pending entries load in full, applied ones as one line.
    pub thread: Vec<FeedbackView>,
    pub steps: Vec<TaskStepView>,
    /// The connection each step that reaches one names, by step.
    pub step_connections: Vec<StepConnectionView>,
    pub skills: Vec<ContextSkillView>,
    pub commits: Vec<ContextCommitView>,
    pub wrapup: Option<WrapupView>,
    pub wrapup_freshness: Freshness,
    pub components: Vec<ProjectComponentView>,
    /// The project's components, for resolving `[[Name]]` in a task's text only; `None` leaves text untouched.
    pub component_lookup: Option<Vec<ProjectComponentView>>,
    /// The project's bindings, for resolving `[[connection:label]]` in a task's text only.
    pub connection_lookup: Vec<ConnectionView>,
    /// The project's tasks, for resolving `[[task:label]]` in a task's text only.
    pub task_lookup: Vec<TaskReferenceView>,
    /// What the project reaches outside Rekall; never a credential.
    pub connections: Vec<ConnectionView>,
    /// How code is written in the project, whole, by where each rule comes from.
    pub principles: Vec<PrincipleGroupView>,
    pub blueprint: Option<String>,
    /// The titles of the project's sections, in the console's order; their bodies stay out.
    pub sections: Vec<String>,
    pub description: Option<String>,
    pub review_feedback: Option<String>,
    /// The task's mockup review state, when waiting under live preview or approved.
    pub mockup_review: Option<MockupReviewView>,
    /// A diagram loaded by its own anchor, with its stored document and drift.
    pub diagram: Option<ContextDiagramView>,
}
