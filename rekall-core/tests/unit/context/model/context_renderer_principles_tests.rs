use rekall_kernel::{Id, Instant};

use super::*;
use crate::context::CarriedPrinciples;
use crate::principle::{PrincipleGroupView, PrincipleOrigin, PrincipleView};

fn a_principle(topic: &str, title: &str, body: &str) -> PrincipleView {
    let now = Instant::now();
    PrincipleView { id: Id::random(), topic_id: Id::random(), topic: topic.into(), title: title.into(), body_markdown: body.into(), created_at: now, updated_at: now }
}

fn from_set(name: &str, language: Option<&str>, principles: Vec<PrincipleView>) -> PrincipleGroupView {
    let origin = PrincipleOrigin::Set { id: Id::random(), name: name.into(), language: language.map(str::to_string), general: false, adopted: true };
    PrincipleGroupView { origin, principles }
}

fn rendered_whole(groups: &[PrincipleGroupView]) -> String {
    ContextRenderer.render_principles(&CarriedPrinciples::Whole(groups.to_vec()))
}

#[test]
fn a_project_without_principles_renders_no_block() {
    assert_eq!(rendered_whole(&[]), "");
    assert_eq!(ContextRenderer.render_principles(&CarriedPrinciples::Counted(0)), "");
}

#[test]
fn a_counted_block_says_how_many_there_are_why_they_are_missing_and_how_to_read_them() {
    let rendered = ContextRenderer.render_principles(&CarriedPrinciples::Counted(89));

    assert!(rendered.starts_with("\n<principles count=\"89\" loaded=\"false\">\n"), "{rendered}");
    assert!(rendered.contains("has 89 principles on how its code is written. They are not loaded, because this session writes no code."), "{rendered}");
    assert!(rendered.contains("Before planning or changing code, read the ones the work needs with `rekall_read_principles`"), "{rendered}");
    assert!(!rendered.contains("<principle title"), "{rendered}");
    assert!(rendered.ends_with("</principles>\n"), "{rendered}");
}

#[test]
fn a_single_counted_principle_is_told_in_the_singular() {
    let rendered = ContextRenderer.render_principles(&CarriedPrinciples::Counted(1));

    assert!(rendered.contains("has 1 principle on how its code is written. It is not loaded"), "{rendered}");
}

#[test]
fn each_principle_says_its_topic_and_layer_and_the_block_how_to_follow_them() {
    let own = vec![a_principle("Modules", "A crate holds one layer", "One per crate.")];
    let groups = [
        from_set("Rust", None, vec![a_principle("Errors", "Return errors as \"values\"", "Through Result.")]),
        from_set("Tauri", Some("Rust"), vec![a_principle("Errors", "A command answers", "Readably.")]),
        PrincipleGroupView { origin: PrincipleOrigin::Project, principles: own },
    ];

    let rendered = rendered_whole(&groups);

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

    let rendered = rendered_whole(&[from_set("Rust", None, vec![a_principle("Other", "Long", &body)])]);

    assert!(rendered.contains(&body));
    assert!(!rendered.contains("[truncated"));
}

#[test]
fn a_general_principle_names_its_level_and_no_language() {
    let origin = PrincipleOrigin::Set { id: Id::random(), name: "General".into(), language: None, general: true, adopted: true };
    let group = PrincipleGroupView { origin, principles: vec![a_principle("Methods", "Handle the refusals first", "Early.")] };

    let rendered = rendered_whole(&[group]);

    assert!(rendered.contains("<principle title=\"Handle the refusals first\" topic=\"Methods\" general=\"true\">"), "{rendered}");
    assert!(!rendered.contains("language=\""), "{rendered}");
}
