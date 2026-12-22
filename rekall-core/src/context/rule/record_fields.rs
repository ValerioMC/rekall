//! The field list a project and a task open their record with, in the order a session reads it.

use rekall_store::{project, task, TaskStatus, TaskStepState};

use crate::dependency::TaskWait;
use crate::step::{flow_entry, TaskStepView};

const AUTO_COMMIT: &str = "on. Claiming a step with `rekall_step`, or writing the wrapup of a task with no steps, commits \
     everything in the project's folder and logs that commit against the step or task. Do not `git commit` \
     yourself.";

const AUTO_APPROVE: &str = "on. A step claimed with `rekall_step`, or a task with no steps claimed by its wrapup, is approved at once: \
     nobody reviews it in the console. The task's status is not changed.";

const KNOWLEDGE: &str = "propose. Before the wrapup that ends this session (before the claim that closes it; on a flow, before the final \
     wrapup), propose what the session adds to the project's knowledge base, and when it finishes the task, every \
     lasting concept the task built: **At the end of a session** in the `/rk` file `enriching.md`. The wrapup then names \
     those pages under `### In the knowledge base`. Proposals capture durable principles, behaviour and high-level \
     design — never source file names, enum types or low-level code details.";

const LIVE_PREVIEW: &str = "on. Any work that changes what a person sees starts with a mockup, designed with the project's design skill where it names \
     one. Plans place a mockup step before the first step that changes a screen, and screen steps build from the approved files in \
     the `<mockup>` block. Call `rekall_preview` with the task anchor and action `prepare`, read the project's CSS and assets, \
     write a standalone `index.html` with HTML and CSS only and example data in the draft, and copy any needed assets from the \
     project or the shared folder into the draft. Scripts, `on*` handlers and `javascript:` URLs are refused on publish; show \
     states with radio buttons, `<details>` or `:target`. Use relative asset paths and skip starting the project's runtime. Call \
     `publish`, tell the user to click **Open mockup** on the task, write no application code, claim nothing, and wait. Apply \
     each review comment to the draft and publish again to update the same browser tab. Claim only after the approval message \
     arrives or when `<mockup state=\"approved\">` appears in context; never approve for the user and never call the approval \
     address. Keep reusable assets in the shared folder for later drafts.";

pub(in crate::context) fn project_fields(project: &project::Model) -> Vec<(String, String)> {
    let settings = [
        (project.auto_commit, "auto-commit", AUTO_COMMIT),
        (project.auto_approve_steps, "auto-approve", AUTO_APPROVE),
        (project.knowledge_proposals, "knowledge", KNOWLEDGE),
        (project.live_preview, "live-preview", LIVE_PREVIEW),
    ];
    let mut fields = vec![("status".to_string(), project.status.name().to_string())];
    fields.extend(settings.into_iter().filter(|(on, ..)| *on).map(|(_, name, text)| (name.to_string(), text.to_string())));
    fields
}

pub(in crate::context) fn task_fields(task: &task::Model, children: &[&task::Model], steps: &[TaskStepView], waits: &[TaskWait]) -> Vec<(String, String)> {
    let summaries = [
        ("kind", task.is_epic().then(|| epic_summary(children))),
        ("steps", checklist_summary(steps)),
        ("drafts", drafts_summary(steps)),
        ("flow", flow_summary(steps)),
        ("depends-on", dependency_summary(waits)),
    ];
    let mut fields = vec![("status".to_string(), task.status.name().to_string())];
    fields.extend(summaries.into_iter().filter_map(|(name, summary)| Some((name.to_string(), summary?))));
    fields
}

/// What an epic is, for its field list: no steps of its own, and how far the tasks under it are.
fn epic_summary(children: &[&task::Model]) -> String {
    let done = children.iter().filter(|child| child.status == TaskStatus::Done).count();
    format!(
        "epic. It holds no steps: {} belong{} to it ({done} done), each inheriting its description and notes.",
        if children.len() == 1 { "1 task".to_string() } else { format!("{} tasks", children.len()) },
        if children.len() == 1 { "s" } else { "" }
    )
}

fn checklist_summary(steps: &[TaskStepView]) -> Option<String> {
    let checklist = steps.iter().filter(|s| !s.state.draft()).count();
    if checklist == 0 {
        return None;
    }
    let done = steps.iter().filter(|s| s.state.complete()).count();
    let running = steps.iter().filter(|s| s.state.running()).count();
    let claimed = steps.iter().filter(|s| s.state == TaskStepState::Claimed).count();
    let mut summary = format!("{done} of {checklist} done, {} open", checklist - done);
    if running > 0 {
        summary.push_str(&format!(", {running} running"));
    }
    if claimed > 0 {
        summary.push_str(&format!(", {claimed} awaiting review"));
    }
    Some(summary)
}

fn drafts_summary(steps: &[TaskStepView]) -> Option<String> {
    let drafts = steps.iter().filter(|s| s.state.draft()).count();
    (drafts > 0).then(|| format!("{drafts} not yet promoted to the checklist"))
}

/// Where a flow stands, for the field list: the step to work and the moves so far. `None` on a
/// plain checklist.
fn flow_summary(steps: &[TaskStepView]) -> Option<String> {
    let routed: Vec<&TaskStepView> = steps.iter().filter(|step| !step.state.draft()).collect();
    if routed.iter().all(|step| step.links.is_empty()) {
        return None;
    }
    let moves: usize = routed.iter().map(|step| step.visits.len()).sum();
    let summary = match (routed.iter().find(|step| step.is_current()), flow_entry(routed.iter().copied())) {
        (Some(current), _) => format!(
            "the steps are routed; the work stands on step {} \"{}\" after {moves} move{}. Claim it with the `outcome` that happened",
            current.position + 1,
            current.title,
            if moves == 1 { "" } else { "s" }
        ),
        (None, Some(entry)) if moves == 0 => {
            format!("the steps are routed and not started: the flow begins at step {} \"{}\"", entry.position + 1, entry.title)
        }
        _ => format!("the steps are routed; no step is current after {moves} moves"),
    };
    Some(summary)
}

/// The tasks this one waits for and where each stands; the run queue starts the task only once all are accepted.
fn dependency_summary(waits: &[TaskWait]) -> Option<String> {
    if waits.is_empty() {
        return None;
    }
    let listed: Vec<String> = waits.iter().map(|wait| format!("`{}` ({})", wait.anchor, wait.state_text())).collect();
    Some(format!("{}. The run queue starts this task only once all are accepted.", listed.join(", ")))
}
