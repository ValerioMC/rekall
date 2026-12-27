//! What a step's text and state have to satisfy before a service writes them.

use rekall_kernel::{jstr, RekallError, Result};
use rekall_store::task_step::{self, MAX_CHARACTERS, TITLE_MAX_CHARACTERS};
use rekall_store::TaskStepState;

use crate::principle::{names_to_choose_from, NamedSet};
use crate::text_rule;

pub(in crate::step) fn awaits_acceptance(step: &task_step::Model) -> bool {
    step.state != TaskStepState::Draft && step.state != TaskStepState::Done
}

/// The step already carrying `title`, ignoring case and the space around it.
pub(in crate::step) fn titled<'a>(steps: &'a [task_step::Model], title: &str) -> Option<&'a task_step::Model> {
    steps.iter().find(|step| jstr::equals_ignore_case(jstr::strip(&step.title), title))
}

pub(in crate::step) fn require_sets_named(followed: &[NamedSet], unnamed: &[&str]) -> Result<()> {
    if followed.is_empty() || unnamed.is_empty() {
        return Ok(());
    }
    Err(RekallError::illegal(format!(
        "Name in `principles` the languages and frameworks each step's work touches, with an empty list for a step that \
         writes no code. Missing on: '{}'. {} Nothing was written.",
        unnamed.join("', '"),
        names_to_choose_from(followed)
    )))
}

pub(in crate::step) fn require_still_to_work(step: &task_step::Model) -> Result<()> {
    if !step.state.complete() {
        return Ok(());
    }
    Err(RekallError::conflict(format!(
        "'{}' is {}. Principles are loaded for a step still to work. Nothing was changed.",
        step.title,
        step.state.name().to_lowercase()
    )))
}

pub(in crate::step) fn step_to_load_for(steps: &[task_step::Model]) -> Result<Option<task_step::Model>> {
    let checklist: Vec<&task_step::Model> = steps.iter().filter(|step| !step.state.draft()).collect();
    if checklist.is_empty() {
        return Ok(None);
    }
    let running = checklist.iter().find(|step| step.state.running());
    let next = running.or_else(|| checklist.iter().find(|step| step.state == TaskStepState::Open));
    let Some(step) = next else {
        return Err(RekallError::conflict(
            "Every step of this task is claimed or done, so there is none to load principles for. Nothing was changed.",
        ));
    };
    Ok(Some((*step).clone()))
}

pub(in crate::step) fn require_unstarted(step: &task_step::Model) -> Result<()> {
    if step.state.unstarted() {
        return Ok(());
    }
    Err(RekallError::illegal(format!(
        "'{}' is {}. A session changes or deletes a draft or an open step only; a step that was started, claimed or \
         accepted is handled in the console. Nothing was changed.",
        step.title,
        step.state.name().to_lowercase()
    )))
}

pub(in crate::step) fn require_names_changeable(step: &task_step::Model) -> Result<()> {
    if step.state.unstarted() {
        return Ok(());
    }
    Err(RekallError::conflict(format!(
        "'{}' is {}, so its languages and frameworks are fixed. Put it back to open to change them.",
        step.title,
        step.state.name().to_lowercase()
    )))
}

/// Move a step between `DRAFT` and `OPEN`. Only those two states move; a step a session has
/// started, claimed or finished is refused.
pub(in crate::step) fn apply_draft(step: &mut task_step::Model, draft: bool) -> Result<()> {
    let current = step.state;
    if draft && current == TaskStepState::Open {
        step.mark_state(TaskStepState::Draft);
    } else if !draft && current == TaskStepState::Draft {
        step.mark_state(TaskStepState::Open);
    } else if draft != (current == TaskStepState::Draft) {
        return Err(RekallError::illegal(format!(
            "'{}' is {} and cannot change its draft state. Only a step that is still draft or open moves between the two.",
            step.title,
            current.name().to_lowercase()
        )));
    }
    Ok(())
}

pub(in crate::step) fn validated_title(title: Option<&str>) -> Result<String> {
    let title =
        text_rule::present(title).ok_or_else(|| RekallError::illegal("A step needs a title. To remove one, delete it."))?;
    text_rule::within(title, TITLE_MAX_CHARACTERS, |length| {
        format!(
            "A step's title is capped at {TITLE_MAX_CHARACTERS} characters and this one is {length}. What it has to \
             satisfy goes in the detail below it."
        )
    })
}

/// A step's detail is optional: blank clears it.
pub(in crate::step) fn validated_guide(guide: Option<&str>) -> Result<Option<String>> {
    text_rule::present(guide)
        .map(|guide| {
            text_rule::within(guide, MAX_CHARACTERS, |length| {
                format!(
                    "A step's guide is capped at {MAX_CHARACTERS} characters and this one is {length}. Keep it to what \
                     the developer needs to review the step, and move the rest into a note."
                )
            })
        })
        .transpose()
}

pub(in crate::step) fn validated_body(body: Option<&str>) -> Result<Option<String>> {
    text_rule::present(body)
        .map(|body| {
            text_rule::within(body, MAX_CHARACTERS, |length| {
                format!(
                    "A step's detail is capped at {MAX_CHARACTERS} characters and this one is {length}. A step that \
                     long is a task of its own; split it, or move the detail into a note."
                )
            })
        })
        .transpose()
}
