use super::inject_overlay_script;

const SCRIPT: &str = r#"<script src="/__rekall_preview/overlay.js" defer></script>"#;

#[test]
fn inserts_before_closing_body_tag() {
    let html = "<!doctype html><html><body><h1>Hello</h1></body></html>";
    let injected = inject_overlay_script(html);
    assert_eq!(injected, format!("<!doctype html><html><body><h1>Hello</h1>{SCRIPT}</body></html>"));
}

#[test]
fn inserts_before_uppercase_closing_body_tag() {
    let html = "<HTML><BODY><p>Hi</p></BODY></HTML>";
    let injected = inject_overlay_script(html);
    assert_eq!(injected, format!("<HTML><BODY><p>Hi</p>{SCRIPT}</BODY></HTML>"));
}

#[test]
fn inserts_before_last_body_when_body_appears_in_content() {
    let html = "<html><body><code></body></code><p>end</p></body></html>";
    let injected = inject_overlay_script(html);
    assert_eq!(injected, format!("<html><body><code></body></code><p>end</p>{SCRIPT}</body></html>"));
}

#[test]
fn inserts_before_closing_html_when_no_body_tag() {
    let html = "<html><head><title>App</title></head></html>";
    let injected = inject_overlay_script(html);
    assert_eq!(injected, format!("<html><head><title>App</title></head>{SCRIPT}</html>"));
}

#[test]
fn appends_to_bare_html_fragment() {
    let html = "<div id=\"app\">Hello</div>";
    let injected = inject_overlay_script(html);
    assert_eq!(injected, format!("<div id=\"app\">Hello</div>{SCRIPT}"));
}
