use rekall_kernel::{Id, RekallError, Result};

use crate::preview::PreviewComment;

const MAX_COMMENT_CHARS: usize = 4_000;
const MAX_TEXT_CHARS: usize = 240;
const MAX_SNIPPET_CHARS: usize = 800;

/// Validates and formats a browser element comment into the prompt sent to the live session.
pub fn format_preview_comment(comment: &PreviewComment) -> Result<String> {
    let body = comment.comment.trim();
    if body.is_empty() {
        return Err(RekallError::illegal("Preview comment cannot be empty."));
    }
    let selector = comment.element.selector.trim();
    if selector.is_empty() {
        return Err(RekallError::illegal("Selected element selector cannot be empty."));
    }
    let body = truncate(body, MAX_COMMENT_CHARS);
    let page_url = comment.element.page_url.trim();
    let tag = comment.element.tag.trim();
    let header_url = if page_url.is_empty() { "/" } else { page_url };
    let element_line = if tag.is_empty() {
        format!("Element: {selector}")
    } else {
        format!("Element: {selector} ({tag})")
    };

    let mut lines = vec![format!("[Live Preview comment on {header_url}]"), element_line];
    if let Some(hint) = comment.element.component_hint.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        lines.push(format!("Component: {hint}"));
    }
    if let Some(text) = comment.element.text.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        lines.push(format!("Text: \"{}\"", truncate(text, MAX_TEXT_CHARS)));
    }
    if let Some(snippet) = comment.element.outer_html_snippet.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        lines.push(format!("Snippet: {}", truncate(snippet, MAX_SNIPPET_CHARS)));
    }
    lines.push(String::new());
    lines.push("Requested change:".into());
    lines.push(body);
    lines.push(String::new());
    lines.push("Apply this change to the mockup draft and publish the next revision so it updates in the same browser tab.".into());
    Ok(lines.join("\n"))
}

/// Formats the message sent to a live session when the user presses OK in the mockup tab.
pub fn format_preview_approval(task_code: &str, revision: Id, approved_path: &str) -> String {
    format!(
        "[Mockup approved for task {task_code}]\n\
         Revision: {revision}\n\
         Approved files: {approved_path}\n\n\
         The user approved this mockup in the browser. Claim the mockup step now and build the following steps to match \
         the approved files at `{approved_path}`."
    )
}

fn truncate(value: &str, max_chars: usize) -> String {
    let mut chars = value.chars();
    let kept: String = chars.by_ref().take(max_chars).collect();
    if chars.next().is_some() {
        format!("{kept}…")
    } else {
        kept
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/preview/rule/preview_prompt_rule_tests.rs"]
mod tests;
