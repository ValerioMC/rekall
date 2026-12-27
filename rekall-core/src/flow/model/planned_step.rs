use crate::flow::PlannedRoute;
use crate::step::VisitBudget;

/// A draft a flow plan proposes, with the routes that leave it. No routes ends the flow there.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PlannedStep {
    pub title: String,
    /// What the step is for, explained to the developer reviewing it.
    pub guide: Option<String>,
    pub detail: Option<String>,
    pub routes: Vec<PlannedRoute>,
    /// How many times the flow may enter it; `None` sets no limit.
    pub max_visits: Option<VisitBudget>,
    /// Whether the step opens a fresh session instead of joining the one running.
    pub starts_session: bool,
    pub principles: Option<Vec<String>>,
}
