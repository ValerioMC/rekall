use rekall_core::context::ContextRenderer;
use rekall_core::knowledge::{SourceCommitView, SourceStepView, TaskSourcesView};

pub(super) fn task_sources_text(task: &TaskSourcesView) -> String {
    let mut blocks = vec![heading(task)];
    blocks.extend(task.description.as_deref().map(|text| tagged("description", "", text)));
    blocks.extend(task.steps.iter().map(step_text));
    blocks.extend(task.wrapup.as_deref().map(|text| tagged("wrapup", "", text)));
    blocks.extend(task.notes.iter().map(|note| tagged("note", &titled(&note.title), &note.body_markdown)));
    blocks.extend((!task.decisions.is_empty()).then(|| ContextRenderer.render_decisions(&task.decisions).trim().to_string()));
    blocks.extend(task.deviations.iter().map(|deviation| {
        let step = format!(" step=\"{}\"{}", deviation.step_number, deviation.step_title.as_deref().map(titled).unwrap_or_default());
        tagged("deviation", &step, &deviation.body_markdown)
    }));
    blocks.extend((!task.commits.is_empty()).then(|| commits_text(&task.commits)));
    blocks.join("\n\n")
}

const DISTILL_FRAMING: &str = "Treat these task records as raw material: extract durable application principles, behaviour, rules \
    and high-level design, and leave out source file names, enum types, internal symbols, database columns and low-level code wiring.";

fn heading(task: &TaskSourcesView) -> String {
    let heading = format!("# Sources of `{}` \"{}\" ({})", task.anchor, task.title, task.status.name());
    match task.step_number {
        Some(number) => format!(
            "{heading}\n\nNarrowed to step {number}: the steps, decisions, deviations and commits are that step's; the description, \
             wrapup and notes are the whole task's.\n\n{DISTILL_FRAMING}"
        ),
        None => format!("{heading}\n\n{DISTILL_FRAMING}"),
    }
}

fn step_text(step: &SourceStepView) -> String {
    let attributes = format!(" n=\"{}\" state=\"{}\"{}", step.number, step.state.name().to_lowercase(), titled(&step.title));
    let detail = step.body_markdown.as_deref().unwrap_or("No detail.");
    let body = match step.guide_markdown.as_deref() {
        Some(guide) => format!("<guide>\n{guide}\n</guide>\n{detail}"),
        None => detail.to_string(),
    };
    tagged("step", &attributes, &body)
}

fn commits_text(commits: &[SourceCommitView]) -> String {
    let lines: Vec<String> = commits
        .iter()
        .map(|commit| {
            let step = commit.step_number.map(|number| format!(" (step {number})")).unwrap_or_default();
            format!("- {}{step} {}", commit.commit_hash, commit.subject)
        })
        .collect();
    tagged("commits", "", &lines.join("\n"))
}

fn titled(title: &str) -> String {
    format!(" title=\"{}\"", title.replace('"', "'"))
}

fn tagged(name: &str, attributes: &str, text: &str) -> String {
    format!("<{name}{attributes}>\n{text}\n</{name}>")
}
