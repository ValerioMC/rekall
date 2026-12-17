use super::*;

#[test]
fn refuses_script_elements() {
    for html in [
        "<p>Hello</p><script>alert(1)</script>",
        r#"<SCRIPT src="app.js"></SCRIPT>"#,
        "<svg><script>alert(1)</script></svg>",
    ] {
        let error = isolate_html(html).unwrap_err();
        assert!(error.is_illegal_argument(), "{error:?}");
        assert!(error.message().contains("<script>"), "{}", error.message());
        assert!(
            error.message().contains("HTML and CSS only"),
            "{}",
            error.message()
        );
    }
}

#[test]
fn refuses_event_handler_attributes() {
    for (html, attr) in [
        (r#"<button onclick="open()">Open</button>"#, "onclick"),
        (r#"<body ONLOAD="init()"><p>Hi</p></body>"#, "onload"),
        (r#"<input onfocus="select()">"#, "onfocus"),
    ] {
        let error = isolate_html(html).unwrap_err();
        assert!(error.is_illegal_argument(), "{error:?}");
        assert!(error.message().contains(attr), "{}", error.message());
        assert!(
            error.message().contains("HTML and CSS only"),
            "{}",
            error.message()
        );
    }
}

#[test]
fn refuses_javascript_urls() {
    for (html, attr) in [
        (r#"<a href="javascript:alert(1)">Go</a>"#, "href"),
        (r#"<a href="  JavaScript:void(0)">Go</a>"#, "href"),
        ("<a href=\"java\tscript:alert(1)\">Go</a>", "href"),
        (r#"<form action="javascript:submit()"></form>"#, "action"),
        (
            r#"<button formaction="javascript:run()">Run</button>"#,
            "formaction",
        ),
        (r#"<iframe src="javascript:alert(1)"></iframe>"#, "src"),
        (r#"<svg><a xlink:href="javascript:alert(1)"></a></svg>"#, "xlink:href"),
    ] {
        let error = isolate_html(html).unwrap_err();
        assert!(error.is_illegal_argument(), "{error:?}");
        assert!(
            error.message().contains("javascript:"),
            "{}",
            error.message()
        );
        assert!(error.message().contains(attr), "{}", error.message());
        assert!(
            error.message().contains("HTML and CSS only"),
            "{}",
            error.message()
        );
    }
}

#[test]
fn allows_radio_button_details_and_target_markup_unchanged() {
    let html = concat!(
        r#"<div class="tabs">"#,
        r#"<input type="radio" name="state" id="state-idle" checked>"#,
        r#"<label for="state-idle">Idle</label>"#,
        r#"<input type="radio" name="state" id="state-busy">"#,
        r#"<label for="state-busy">Busy</label>"#,
        r#"<details open><summary>More</summary><p>Notes</p></details>"#,
        r##"<a href="#panel">Jump</a>"##,
        r#"<div id="panel" data-on-state="ready">Panel</div>"#,
        r#"</div>"#
    );
    let isolated = isolate_html(html).unwrap();
    assert_eq!(isolated, html);
}

#[test]
fn keeps_existing_isolation_removals() {
    let html = concat!(
        r#"<base href="https://example.com/">"#,
        r#"<meta http-equiv="refresh" content="0;url=https://example.com">"#,
        r#"<link rel="stylesheet" href="app.css">"#,
        r#"<link rel="preconnect" href="https://example.com">"#,
        r#"<a href="https://example.com" target="_blank" ping="/p" download="x">Out</a>"#,
        r##"<a href="#section">In</a>"##,
    );
    let isolated = isolate_html(html).unwrap();
    assert!(!isolated.contains("<base"));
    assert!(!isolated.contains("http-equiv"));
    assert!(!isolated.contains("preconnect"));
    assert!(!isolated.contains("https://example.com"));
    assert!(!isolated.contains("target="));
    assert!(!isolated.contains("ping="));
    assert!(!isolated.contains("download="));
    assert!(isolated.contains(r#"<link rel="stylesheet" href="app.css">"#));
    assert!(isolated.contains(r##"<a href="#section">In</a>"##));
}
