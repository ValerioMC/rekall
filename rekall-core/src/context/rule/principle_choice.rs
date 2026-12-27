use rekall_kernel::Id;
use rekall_store::task_step;

use crate::context::{ContextRecord, NamedPrinciples, SessionPurpose};
use crate::step::session_of;

pub(in crate::context) fn narrows(purpose: SessionPurpose, auto_commit: bool) -> bool {
    purpose == SessionPurpose::Work && auto_commit
}

pub(in crate::context) fn steps_counting(steps: &[task_step::Model], is_flow: bool) -> Option<Vec<Id>> {
    let checklist: Vec<task_step::Model> = steps.iter().filter(|step| !step.state.draft()).cloned().collect();
    if checklist.is_empty() {
        return None;
    }
    if is_flow {
        return Some(checklist.iter().filter(|step| !step.state.complete()).map(|step| step.id).collect());
    }
    let Some(next) = checklist.iter().find(|step| !step.state.complete()) else {
        return Some(Vec::new());
    };
    Some(session_of(&checklist, next.id).iter().map(|step| step.id).collect())
}

pub fn choose_principles(records: &mut [ContextRecord]) {
    let choices: Vec<(String, NamedPrinciples)> = records.iter().filter_map(choice_of).collect();
    for (project_anchor, names) in &choices {
        for record in records.iter_mut() {
            narrow(record, project_anchor, names);
            for reference in record.references.iter_mut() {
                narrow(reference, project_anchor, names);
            }
        }
    }
}

fn choice_of(record: &ContextRecord) -> Option<(String, NamedPrinciples)> {
    let names = record.named_principles.clone()?;
    let project = record.references.iter().find(|reference| reference.kind == "Project")?;
    Some((project.anchor.clone(), names))
}

fn narrow(record: &mut ContextRecord, project_anchor: &str, names: &NamedPrinciples) {
    if record.kind == "Project" && record.anchor == project_anchor {
        record.principles.narrow(names);
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/context/rule/principle_choice_tests.rs"]
mod tests;
