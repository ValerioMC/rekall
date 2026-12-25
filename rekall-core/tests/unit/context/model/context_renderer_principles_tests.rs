use rekall_kernel::{Id, Instant};

use super::*;
use crate::principle::{PrincipleGroupView, PrincipleOrigin, PrincipleView};

fn a_principle(topic: &str, title: &str, body: &str) -> PrincipleView {
    let now = Instant::now();
    PrincipleView { id: Id::random(), topic_id: Id::random(), topic: topic.into(), title: title.into(), body_markdown: body.into(), created_at: now, updated_at: now }
}

fn from_set(name: &str, language: Option<&str>, principles: Vec<PrincipleView>) -> PrincipleGroupView {
    let origin = PrincipleOrigin::Set { id: Id::random(), name: name.into(), language: language.map(str::to_string), general: false, adopted: true };
    PrincipleGroupView { origin, principles }
}

#[test]
fn a_project_without_principles_renders_no_block() {
    assert_eq!(ContextRenderer.render_principles(&[]), "");
}

#[test]
fn each_principle_says_its_topic_and_layer_and_the_block_how_to_follow_them() {
    let own = vec![a_principle("Modules", "A crate holds one layer", "One per crate.")];
    let groups = [
        from_set("Rust", None, vec![a_principle("Errors", "Return errors as \"values\"", "Through Result.")]),
        from_set("Tauri", Some("Rust"), vec![a_principle("Errors", "A command answers", "Readably.")]),
        PrincipleGroupView { origin: PrincipleOrigin::Project, principles: own },
    ];

    let rendered = ContextRenderer.render_principles(&groups);

    assert!(rendered.starts_with("\n<principles count=\"3\">\n"), "{rendered}");
    assert!(rendered.contains("follow every one in what you plan, build or change"), "{rendered}");
    assert!(rendered.contains("from general to specific: General, for any language, then a language, its frameworks, and the project's own"), "{rendered}");
    assert!(rendered.contains("the more specific wins"), "{rendered}");
    assert!(rendered.contains("say so and ask"), "{rendered}");
    let language = "<principle title=\"Return errors as 'values'\" topic=\"Errors\" language=\"Rust\">\nThrough Result.\n</principle>";
    let framework = "<principle title=\"A command answers\" topic=\"Errors\" language=\"Rust\" framework=\"Tauri\">\nReadably.\n</principle>";
    let project = "<principle title=\"A crate holds one layer\" topic=\"Modules\" own=\"true\">\nOne per crate.\n</principle>";
    for element in [language, framework, project] {
        assert!(rendered.contains(element), "{rendered}");
    }
    assert!(rendered.ends_with("</principles>\n"), "{rendered}");
}

#[test]
fn a_body_at_its_cap_comes_out_whole() {
    let body = "b".repeat(rekall_store::principle::BODY_MAX_CHARACTERS);

    let rendered = ContextRenderer.render_principles(&[from_set("Rust", None, vec![a_principle("Other", "Long", &body)])]);

    assert!(rendered.contains(&body));
    assert!(!rendered.contains("[truncated"));
}

#[test]
fn a_general_principle_names_its_level_and_no_language() {
    let origin = PrincipleOrigin::Set { id: Id::random(), name: "General".into(), language: None, general: true, adopted: true };
    let group = PrincipleGroupView { origin, principles: vec![a_principle("Methods", "Handle the refusals first", "Early.")] };

    let rendered = ContextRenderer.render_principles(&[group]);

    assert!(rendered.contains("<principle title=\"Handle the refusals first\" topic=\"Methods\" general=\"true\">"), "{rendered}");
    assert!(!rendered.contains("language=\""), "{rendered}");
}
