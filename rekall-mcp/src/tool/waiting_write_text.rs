use rekall_core::knowledge::{KnowledgeAction, WaitingWrite};

/// What a session is told when its write waits for a person instead of landing.
pub(crate) fn waiting_write_text(waiting: &WaitingWrite) -> String {
    let change = &waiting.recorded.change;
    let kind = match change.action {
        KnowledgeAction::Add => "a new",
        KnowledgeAction::Rewrite => "a rewrite of the",
        KnowledgeAction::Remove => "the removal of the",
    };
    let replaced = if waiting.recorded.replaced { " It took the place of the change already waiting on it." } else { "" };
    format!(
        "`{}` reviews what sessions write, so nothing was changed: {kind} {} \"{}\" waits in the console until a person accepts \
         it.{replaced}",
        waiting.project_anchor,
        change.subject_word(),
        change.title
    )
}

#[cfg(test)]
#[path = "../../tests/unit/tool/waiting_write_text_tests.rs"]
mod tests;
