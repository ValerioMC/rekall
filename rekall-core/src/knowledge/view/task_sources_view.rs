use rekall_store::TaskStatus;

use crate::decision::DecisionView;
use crate::deviation::DeviationView;
use crate::knowledge::{SourceCommitView, SourceNoteView, SourceStepView};

/// Everything a task holds that knowledge can be written from. With `step_number` set the steps,
/// decisions, deviations and commits are that step's; description, wrapup and notes stay whole.
#[derive(Clone, Debug)]
pub struct TaskSourcesView {
    pub code: String,
    pub anchor: String,
    pub title: String,
    pub status: TaskStatus,
    pub step_number: Option<i32>,
    pub description: Option<String>,
    pub steps: Vec<SourceStepView>,
    pub wrapup: Option<String>,
    pub notes: Vec<SourceNoteView>,
    pub decisions: Vec<DecisionView>,
    pub deviations: Vec<DeviationView>,
    pub commits: Vec<SourceCommitView>,
}

impl TaskSourcesView {
    /// How long the texts of these sources are, so a reader can size a batch.
    pub fn characters(&self) -> usize {
        let steps = self.steps.iter().flat_map(|step| step.guide_markdown.as_deref().into_iter().chain(step.body_markdown.as_deref()));
        let notes = self.notes.iter().map(|note| note.body_markdown.as_str());
        let deviations = self.deviations.iter().map(|deviation| deviation.body_markdown.as_str());
        let task = self.description.as_deref().into_iter().chain(self.wrapup.as_deref());
        task.chain(steps).chain(notes).chain(deviations).map(|text| text.chars().count()).sum()
    }
}
