use rekall_core::knowledge::{KnowledgeBaseView, KnowledgeChangeView, KnowledgeSnapshot};
use rekall_core::section::{CoordinateView, ProjectSectionView, SectionContextView};

use crate::tool::entry_line;

pub(super) fn knowledge_base_text(base: &KnowledgeBaseView) -> String {
    [
        format!(
            "# Knowledge base of `{}`\n\nRead a page with `rekall_read_sections` and a component with `rekall_read_components`; the \
             blueprint arrives with the project's context.",
            base.project_anchor
        ),
        pages_text(base),
        entries_text(base),
        components_text(&base.components),
        waiting_text(&base.waiting),
    ]
    .join("\n\n")
}

fn pages_text(base: &KnowledgeBaseView) -> String {
    if base.pages.is_empty() {
        return "## Pages\n\nThe project has no pages.".to_string();
    }
    let areas: Vec<String> = base.areas.iter().filter_map(|area| area_text(area, &base.pages)).collect();
    format!("## Pages\n\n{}", areas.join("\n"))
}

fn area_text(area: &SectionContextView, pages: &[ProjectSectionView]) -> Option<String> {
    let lines: Vec<String> = pages
        .iter()
        .filter(|page| page.context_id == area.id)
        .map(|page| format!("- {} ({} characters)", page.title, page.body_markdown.chars().count()))
        .collect();
    (!lines.is_empty()).then(|| format!("{}:\n{}", area.title, lines.join("\n")))
}

fn entries_text(base: &KnowledgeBaseView) -> String {
    if base.entries.is_empty() {
        return "## Where to find it\n\nNo entries.".to_string();
    }
    let lines: Vec<String> = base.entries.iter().map(|entry| entry_on_page(entry, &base.pages)).collect();
    format!("## Where to find it\n\n{}", lines.join("\n"))
}

fn entry_on_page(entry: &CoordinateView, pages: &[ProjectSectionView]) -> String {
    let page = pages.iter().find(|page| page.id == entry.section_id).map(|page| page.title.as_str()).unwrap_or_default();
    format!("{} | on page \"{page}\"", entry_line(entry))
}

fn components_text(names: &[String]) -> String {
    if names.is_empty() {
        return "## Components\n\nThe project has no components.".to_string();
    }
    format!("## Components\n\n{}", names.iter().map(|name| format!("- {name}")).collect::<Vec<_>>().join("\n"))
}

fn waiting_text(waiting: &[KnowledgeChangeView]) -> String {
    if waiting.is_empty() {
        return "## Waiting for review\n\nNothing is waiting.".to_string();
    }
    let changes: Vec<String> = waiting.iter().map(change_text).collect();
    format!(
        "## Waiting for review ({})\n\nOne change waits per record: to add to one, send the whole of it again with `replace`.\n\n{}",
        waiting.len(),
        changes.join("\n\n")
    )
}

fn change_text(change: &KnowledgeChangeView) -> String {
    let from = if change.source_task_codes.is_empty() { String::new() } else { format!(", from {}", change.source_task_codes.join(", ")) };
    let mut parts = vec![
        format!("### {} {} \"{}\"{from}", change.action.name().to_lowercase(), change.subject_word(), change.title),
        format!("Reason: {}", change.reason),
    ];
    parts.extend(change.after.as_ref().map(proposed_text));
    parts.join("\n")
}

fn proposed_text(after: &KnowledgeSnapshot) -> String {
    match after {
        KnowledgeSnapshot::Page(page) => format!("Title: {}\nArea: {}\n<proposed>\n{}\n</proposed>", page.title, page.area, page.body),
        KnowledgeSnapshot::Coordinate(entry) => format!(
            "Page: {}\nEnvironment: {}\nAddress: {}\nNote: {}\nConnection: {}",
            entry.page,
            entry.environment,
            entry.address,
            entry.note,
            entry.connection.as_deref().unwrap_or_default()
        ),
        KnowledgeSnapshot::Blueprint(blueprint) => format!("<proposed>\n{}\n</proposed>", blueprint.markdown),
        KnowledgeSnapshot::Component(component) => format!(
            "Folder: {}\nSummary: {}\n<proposed>\n{}\n</proposed>",
            component.folder, component.summary, component.description
        ),
    }
}
