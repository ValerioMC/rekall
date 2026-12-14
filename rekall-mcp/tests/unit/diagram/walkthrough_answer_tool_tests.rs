use rekall_core::diagram::WalkthroughNoteAuthor;
use rekall_kernel::Instant;

use super::*;

fn stored(sheet: i32) -> WalkthroughNoteView {
    let now = Instant::now();
    WalkthroughNoteView {
        id: Id::random(), diagram_id: Id::random(), sheet, message: "#3".into(), author: WalkthroughNoteAuthor::Session,
        question: Some("Why?".into()), body: "Because.".into(), created_at: now, updated_at: now,
    }
}

#[test]
fn the_report_names_the_step_the_way_it_was_asked() {
    let first = stored(0);
    let second = stored(2);

    assert_eq!(report(&first), format!("The answer is on step #3 of diagram `{}`; the console shows it under that step now.", first.diagram_id));
    assert!(report(&second).contains("step 2#3"));
}

#[test]
fn a_diagram_that_is_no_id_is_refused() {
    assert!(diagram_id(" 3f2a9c1e ").is_err());
    let id = Id::random();
    assert_eq!(diagram_id(&format!(" {id} ")).unwrap(), id);
}
