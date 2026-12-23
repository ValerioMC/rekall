use rekall_kernel::Id;

use super::*;
use crate::principle::{PrincipleGroupView, PrincipleOrigin, PrincipleView};

fn a_principle(title: &str, body: &str) -> PrincipleView {
    PrincipleView { id: Id::random(), title: title.into(), body_markdown: body.into() }
}

fn from_set(name: &str, principles: Vec<PrincipleView>) -> PrincipleGroupView {
    PrincipleGroupView { origin: PrincipleOrigin::Set { id: Id::random(), name: name.into(), adopted: true }, principles }
}

#[test]
fn a_project_without_principles_renders_no_block() {
    assert_eq!(ContextRenderer.render_principles(&[]), "");
}

#[test]
fn each_principle_says_where_it_comes_from_and_the_block_how_to_follow_them() {
    let groups = [
        from_set("Rust application", vec![a_principle("How to divide \"modules\"", "One per domain.")]),
        PrincipleGroupView { origin: PrincipleOrigin::Project, principles: vec![a_principle("How to name a channel", "After its source.")] },
    ];

    let rendered = ContextRenderer.render_principles(&groups);

    assert!(rendered.starts_with("\n<principles count=\"2\">\n"), "{rendered}");
    assert!(rendered.contains("follow every one in what you plan, build or change"), "{rendered}");
    assert!(rendered.contains("the project's own wins"), "{rendered}");
    assert!(rendered.contains("say so and ask"), "{rendered}");
    assert!(rendered.contains("<principle title=\"How to divide 'modules'\" set=\"Rust application\">\nOne per domain.\n</principle>"), "{rendered}");
    assert!(rendered.contains("<principle title=\"How to name a channel\" own=\"true\">\nAfter its source.\n</principle>"), "{rendered}");
    assert!(rendered.ends_with("</principles>\n"), "{rendered}");
}

#[test]
fn a_body_at_its_cap_comes_out_whole() {
    let body = "b".repeat(rekall_store::principle::BODY_MAX_CHARACTERS);

    let rendered = ContextRenderer.render_principles(&[from_set("Rust application", vec![a_principle("Long", &body)])]);

    assert!(rendered.contains(&body));
    assert!(!rendered.contains("[truncated"));
}
