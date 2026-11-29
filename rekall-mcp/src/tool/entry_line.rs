use rekall_core::section::CoordinateView;

pub(crate) fn entry_line(entry: &CoordinateView) -> String {
    let environment = if entry.environment.is_empty() { String::new() } else { format!(" ({})", entry.environment) };
    let mut parts = vec![format!("- {}{environment}: {}", entry.name, entry.address)];
    parts.extend((!entry.note.is_empty()).then(|| entry.note.clone()));
    parts.extend(entry.connection_label.as_ref().map(|label| format!("connection `{label}`")));
    parts.extend(entry.source_task_code.as_ref().map(|code| format!("from `task:{code}`")));
    parts.join(" | ")
}
