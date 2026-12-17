use rekall_kernel::RekallError;

use super::*;
use crate::preview::{PreviewElementContext, PreviewRect};

fn sample_comment(comment: &str, selector: &str) -> PreviewComment {
    PreviewComment {
        comment: comment.into(),
        element: PreviewElementContext {
            selector: selector.into(),
            tag: "button".into(),
            text: Some("Save changes".into()),
            page_url: "/projects/rekall/settings".into(),
            component_hint: Some("ProjectGeneralPane".into()),
            outer_html_snippet: Some("<button class=\"btn\">Save changes</button>".into()),
            rect: Some(PreviewRect { x: 10.0, y: 20.0, width: 120.0, height: 32.0 }),
        },
    }
}

#[test]
fn formats_element_context_and_requested_change() {
    let prompt = format_preview_comment(&sample_comment("Make this button secondary", "[data-testid='save-btn']")).unwrap();

    assert!(prompt.contains("[Live Preview comment on /projects/rekall/settings]"), "{prompt}");
    assert!(prompt.contains("Element: [data-testid='save-btn'] (button)"), "{prompt}");
    assert!(prompt.contains("Component: ProjectGeneralPane"), "{prompt}");
    assert!(prompt.contains("Text: \"Save changes\""), "{prompt}");
    assert!(prompt.contains("Make this button secondary"), "{prompt}");
    assert!(prompt.ends_with("Apply this change to the mockup draft and publish the next revision so it updates in the same browser tab."), "{prompt}");
}

#[test]
fn refuses_blank_comment_or_blank_selector() {
    assert!(matches!(format_preview_comment(&sample_comment("   ", "#save")).unwrap_err(), RekallError::IllegalArgument(_)));
    assert!(matches!(format_preview_comment(&sample_comment("Fix spacing", "   ")).unwrap_err(), RekallError::IllegalArgument(_)));
}

#[test]
fn truncates_oversized_comment_and_snippet() {
    let mut comment = sample_comment(&"a".repeat(5_000), "#save");
    comment.element.outer_html_snippet = Some("b".repeat(1_200));

    let prompt = format_preview_comment(&comment).unwrap();

    assert!(prompt.contains('…'));
    assert!(prompt.len() < 5_500);
}
