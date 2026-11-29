use rekall_core::section::SectionWritten;

use super::report;

fn written(replaced: bool) -> SectionWritten {
    SectionWritten {
        title: "Deployment".into(), context_title: "Operations".into(), project_anchor: "project:vega".into(), sections_on_project: 2,
        replaced,
    }
}

#[test]
fn a_new_section_is_reported_with_its_context() {
    let said = report(&written(false));

    assert!(said.contains("Section \"Deployment\" written on `project:vega`, in the context \"Operations\""), "{said}");
    assert!(said.contains("2 sections"), "{said}");
}

#[test]
fn a_rewritten_section_says_its_earlier_text_is_kept() {
    let said = report(&written(true));

    assert!(said.contains("rewritten"), "{said}");
    assert!(said.contains("last 5 versions"), "{said}");
}
