use rekall_store::section_coordinate;

const HEADING: &str = "## Where to find it";
const HEADER: &str = "| Name | Address | Environment | Note |\n|---|---|---|---|";

/// A page's markdown followed by its entries as a table, unchanged when it has none.
pub(super) fn appended_to(markdown: &str, entries: &[&section_coordinate::Model]) -> String {
    if entries.is_empty() {
        return markdown.to_string();
    }
    let rows: Vec<String> = entries.iter().map(|entry| row(entry)).collect();
    format!("{markdown}\n\n{HEADING}\n\n{HEADER}\n{}", rows.join("\n"))
}

fn row(entry: &section_coordinate::Model) -> String {
    format!("| {} | {} | {} | {} |", text_cell(&entry.name), code_cell(&entry.address), text_cell(&entry.environment), text_cell(&entry.note))
}

/// Printed as written: every punctuation mark escaped, so none of it reads as markdown.
fn text_cell(text: &str) -> String {
    one_line(text).chars().flat_map(|character| character.is_ascii_punctuation().then_some('\\').into_iter().chain([character])).collect()
}

/// A code span, fenced with more backticks than the text holds; a pipe still has to be escaped
/// inside a table.
fn code_cell(text: &str) -> String {
    let text = one_line(text);
    let fence = "`".repeat(text.split(|character| character != '`').map(str::len).max().unwrap_or(0) + 1);
    let padding = if text.starts_with('`') || text.ends_with('`') { " " } else { "" };
    format!("{fence}{padding}{}{padding}{fence}", text.replace('|', "\\|"))
}

fn one_line(text: &str) -> String {
    text.replace(['\r', '\n'], " ")
}

#[cfg(test)]
#[path = "../../../tests/unit/export/rule/coordinate_table_tests.rs"]
mod tests;
