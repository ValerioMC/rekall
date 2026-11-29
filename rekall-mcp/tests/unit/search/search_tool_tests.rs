use rekall_core::search::{SearchHit, SearchHitKind};
use rekall_core::ProjectRef;
use rekall_kernel::Id;

use super::{is_too_short, project_of, report, too_short_message};

fn hit(kind: SearchHitKind, title: &str, anchor: &str, excerpt: &str) -> SearchHit {
    SearchHit {
        kind, project_id: Id::random(), task_id: None, step_id: None, document_id: None, page_id: None, entry_id: None, title: title.into(),
        r#where: anchor.into(), context_anchor: anchor.into(), page_title: None, excerpt: excerpt.into(),
    }
}

fn on_page(kind: SearchHitKind, title: &str, page: &str, excerpt: &str) -> SearchHit {
    SearchHit { page_title: Some(page.into()), ..hit(kind, title, "project:vega", excerpt) }
}

#[test]
fn a_page_and_an_entry_say_their_project_their_page_and_how_to_read_it() {
    let found = report(
        "grafana",
        None,
        &[
            on_page(SearchHitKind::Page, "Monitoring", "Monitoring", "Watched in Grafana."),
            on_page(SearchHitKind::Entry, "Payments dashboard", "Monitoring", "https://grafana.vega.example"),
        ],
    );

    assert!(found.contains("a page is read as its line says"), "{found}");
    assert!(
        found.contains("- page \"Monitoring\": `project:vega`, read it with `rekall_read_sections` and title \"Monitoring\"\n  Watched in Grafana."),
        "{found}"
    );
    assert!(
        found.contains(
            "- entry \"Payments dashboard\" on page \"Monitoring\": `project:vega`, read the page with `rekall_read_sections` and \
             title \"Monitoring\""
        ),
        "{found}"
    );
}

#[test]
fn a_result_shows_its_kind_title_anchor_and_excerpt_and_nothing_more() {
    let found = report("pdf", Some(&ProjectRef::bare("vega")), &[hit(SearchHitKind::Wrapup, "Export", "project:vega task:export", "…renders the PDF…")]);

    assert!(found.starts_with("1 result for \"pdf\" in `project:vega`."), "{found}");
    assert!(found.contains("- wrapup \"Export\": `project:vega task:export`\n  …renders the PDF…"), "{found}");
}

#[test]
fn a_note_is_loaded_by_its_own_anchor_not_by_the_task_it_opens_on() {
    let mut note = hit(SearchHitKind::Note, "ledger.md", "project:vega task:checkout", "the ledger rules");
    note.context_anchor = "note:3f2a9c1e".into();

    let found = report("ledger", None, &[note]);

    assert!(found.contains("`note:3f2a9c1e`"), "{found}");
    assert!(!found.contains("task:checkout"), "{found}");
}

#[test]
fn no_result_says_where_it_looked() {
    assert_eq!(report("pdf", None, &[]), "Nothing in every project matches \"pdf\".");
    assert_eq!(report("pdf", Some(&ProjectRef::bare("vega")), &[]), "Nothing in `project:vega` matches \"pdf\".");
}

#[test]
fn a_term_under_three_characters_is_answered_with_a_message_not_an_error() {
    assert!(is_too_short("ab"));
    assert!(is_too_short("  ab  "));
    assert!(!is_too_short("abc"));
    assert!(too_short_message().contains("at least 3 characters"));
}

#[test]
fn only_a_project_anchor_narrows_the_search() {
    assert_eq!(project_of(None).unwrap(), None);
    assert_eq!(project_of(Some("project:vega")).unwrap(), Some(ProjectRef::bare("vega")));
    assert_eq!(project_of(Some("project:vega task:report")).unwrap(), Some(ProjectRef::bare("vega")));
    assert_eq!(project_of(Some("company:Acme project:vega")).unwrap(), Some(ProjectRef::in_company("Acme", "vega")));
    assert!(project_of(Some("company:acme")).is_err());
}
