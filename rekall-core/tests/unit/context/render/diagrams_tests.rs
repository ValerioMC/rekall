use rekall_kernel::Id;

use super::*;
use crate::diagram::DiagramFreshness;

fn link(kind: LinkDriftKind) -> LinkDriftView {
    LinkDriftView {
        sheet: 0,
        key: "broker".into(),
        source_index: 0,
        file: "src/broker.rs".into(),
        start_line: Some(3),
        end_line: Some(6),
        symbol: Some("Broker::open_session".into()),
        kind,
    }
}

fn diagram(drift: Option<DiagramDriftView>, explanation_missing: bool) -> ContextDiagramView {
    ContextDiagramView { id: Id::random(), walkthrough: true, explanation_missing, document_json: r#"{"sheets":[]}"#.into(), drift }
}

#[test]
fn a_drifted_diagram_lists_each_link_with_where_it_sits_and_what_became_of_it() {
    let drift = DiagramDriftView {
        diagram_id: Id::random(),
        status: DiagramFreshness::Drifted,
        commit_hash: Some("c8bce30".into()),
        current_head: Some("4e1d0a2".into()),
        can_relink_lines: false,
        drifted_links: vec![link(LinkDriftKind::Shifted { start_line: 23, end_line: 26 }), link(LinkDriftKind::Modified)],
    };
    let out = ContextRenderer.render_diagram(Some(&diagram(Some(drift), false)));
    assert!(out.contains(r#"<diagram-drift status="DRIFTED" head="4e1d0a2" drifted="2">"#), "{out}");
    assert!(out.contains(r#"- `sheets[0].links["broker"][0]`: `src/broker.rs` lines 3-6, `Broker::open_session`: shifted to lines 23-26"#), "{out}");
    assert!(out.contains(": the code inside the span changed"), "{out}");
    assert!(out.contains("<diagram-document>\n{\"sheets\":[]}\n</diagram-document>"), "{out}");
    assert!(!out.contains("diagram-explanation"));
}

#[test]
fn an_older_walkthrough_is_flagged_for_its_missing_explanation() {
    let out = ContextRenderer.render_diagram(Some(&diagram(None, true)));
    assert!(out.contains("<diagram-explanation missing=\"true\">"), "{out}");
}

#[test]
fn a_record_that_is_no_diagram_renders_nothing_here() {
    assert_eq!(ContextRenderer.render_diagram(None), "");
}
