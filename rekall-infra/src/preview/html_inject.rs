const OVERLAY_SCRIPT_TAG: &str = r#"<script src="/__rekall_preview/overlay.js" defer></script>"#;

/// Inserts the preview overlay script before the last closing `</body>` or `</html>` tag, or
/// appends it to fragments that carry neither.
pub fn inject_overlay_script(html: &str) -> String {
    let lower = html.to_ascii_lowercase();
    if let Some(pos) = lower.rfind("</body>").or_else(|| lower.rfind("</html>")) {
        let mut out = String::with_capacity(html.len() + OVERLAY_SCRIPT_TAG.len());
        out.push_str(&html[..pos]);
        out.push_str(OVERLAY_SCRIPT_TAG);
        out.push_str(&html[pos..]);
        out
    } else {
        let mut out = String::with_capacity(html.len() + OVERLAY_SCRIPT_TAG.len());
        out.push_str(html);
        out.push_str(OVERLAY_SCRIPT_TAG);
        out
    }
}

#[cfg(test)]
#[path = "../../tests/unit/preview/html_inject_tests.rs"]
mod tests;
