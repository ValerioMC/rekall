use rekall_core::knowledge::{DueTaskView, ProjectKnowledgeView};

use super::knowledge_base_text::knowledge_base_text;

/// How far the project's scan is and what to read next, before what its knowledge base says.
pub(super) fn scan_text(read: &ProjectKnowledgeView) -> String {
    let counts = read.coverage;
    let heading = format!(
        "# Scan of `{}`: {} of {} executed tasks read, {} due",
        read.base.project_anchor, counts.covered, counts.executed, counts.due
    );
    format!("{heading}\n\n{}\n\n{}", due_text(&read.next_due), knowledge_base_text(&read.base))
}

fn due_text(next_due: &[DueTaskView]) -> String {
    if next_due.is_empty() {
        return "Every executed task has been read.".to_string();
    }
    let lines: Vec<String> = next_due
        .iter()
        .map(|task| format!("- `task:{}` \"{}\" ({} characters of sources)", task.code, task.title, task.characters))
        .collect();
    format!(
        "## Next due tasks, oldest first\n\n{}\n\nRead each with `rekall_read_knowledge` on its anchor, propose, and name them all in \
         `covered`. Ask again for the next ones.",
        lines.join("\n")
    )
}
