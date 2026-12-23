use rekall_kernel::Id;

use super::*;
use crate::claude::InMemoryTerminalHost;
use crate::knowledge::PageDiscussionTarget;

fn asking(mode: TerminalMode) -> TerminalOpening {
    TerminalOpening {
        target: TerminalTarget::Project(Id::random()),
        provider: SessionProvider::Claude,
        skip_permissions: false,
        model: None,
        effort: None,
        mode,
        kind: SessionKind::Chat,
    }
}

fn live(mode: TerminalMode) -> TerminalView {
    TerminalView {
        discussion: mode.page_discussion(),
        mode,
        ..InMemoryTerminalHost::session_on(TerminalTarget::Project(Id::random()), SessionKind::Chat)
    }
}

fn a_page() -> TerminalMode {
    TerminalMode::DiscussPage { target: PageDiscussionTarget::Page { id: Id::random() } }
}

#[test]
fn a_discussion_asked_again_continues_the_live_one() {
    let page = a_page();

    assert!(asking(TerminalMode::DiscussKnowledge).continues_live_discussion(&live(TerminalMode::DiscussKnowledge)).unwrap());
    assert!(asking(page.clone()).continues_live_discussion(&live(page)).unwrap());
}

#[test]
fn a_knowledge_discussion_and_any_other_session_refuse_each_other_in_both_directions() {
    for other in [TerminalMode::Consolidate, TerminalMode::Harvest, TerminalMode::Inventory, a_page()] {
        let over_it = asking(TerminalMode::DiscussKnowledge).continues_live_discussion(&live(other.clone()));
        let under_it = asking(other.clone()).continues_live_discussion(&live(TerminalMode::DiscussKnowledge));

        assert!(matches!(over_it, Err(RekallError::Conflict(_))), "over {other}");
        assert!(matches!(under_it, Err(RekallError::Conflict(_))), "{other} over it");
    }
}

#[test]
fn a_page_discussion_refuses_another_page_and_any_other_session() {
    assert!(asking(a_page()).continues_live_discussion(&live(a_page())).is_err());
    assert!(asking(a_page()).continues_live_discussion(&live(TerminalMode::Harvest)).is_err());
    assert!(asking(TerminalMode::Harvest).continues_live_discussion(&live(a_page())).is_err());
}

#[test]
fn sessions_that_discuss_no_knowledge_share_the_live_one_and_type_their_line() {
    assert!(!asking(TerminalMode::Harvest).continues_live_discussion(&live(TerminalMode::Consolidate)).unwrap());
}
