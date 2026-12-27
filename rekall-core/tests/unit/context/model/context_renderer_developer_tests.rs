use rekall_kernel::{Id, Instant};
use rekall_store::{task_step, TaskStepState};

use super::*;
use crate::component::ComponentReferences;
use crate::step::{StepFlowRows, StepSetNames, TaskStepView};

fn backend_architect() -> DeveloperProfileView {
    DeveloperProfileView {
        role: "Backend architect".into(),
        familiar_with: "Java, Spring, SQL".into(),
        learning: "Vue 3 reactivity\nCSS grid".into(),
        preferences: String::new(),
    }
}

fn record(anchor: &str) -> ContextRecord {
    ContextRecord { anchor: anchor.into(), kind: "Task".into(), label: anchor.into(), ..ContextRecord::default() }
}

#[test]
fn a_saved_profile_opens_the_context_once_before_every_record() {
    let rendered = ContextRenderer.render(&backend_architect(), &[record("task:RV-1"), record("task:RV-2")]);

    assert_eq!(rendered.matches("<developer>").count(), 1, "{rendered}");
    assert!(rendered.find("<developer>").unwrap() < rendered.find("## Task").unwrap(), "{rendered}");
    assert!(rendered.contains("knowledge pages"), "{rendered}");
    assert!(rendered.contains("- `role`:\n  Backend architect\n"), "{rendered}");
    assert!(rendered.contains("- `explain-more`:\n  Vue 3 reactivity\n  CSS grid\n"), "{rendered}");
}

#[test]
fn a_blank_field_of_the_profile_is_left_out() {
    let rendered = ContextRenderer.render_developer(&backend_architect());

    assert!(!rendered.contains("`preferences`"), "{rendered}");
}

#[test]
fn no_profile_saved_renders_no_developer_block() {
    let rendered = ContextRenderer.render(&DeveloperProfileView::default(), &[record("task:RV-1")]);

    assert!(!rendered.contains("<developer>"), "{rendered}");
}

#[test]
fn an_open_step_carries_its_detail_to_the_session_and_never_its_guide() {
    let mut step = task_step::Model::new(Id::random(), "Aggregate".into(), 0, Instant::now());
    step.state = TaskStepState::Open;
    step.guide_markdown = Some("Why the totals matter to the report".into());
    step.body_markdown = Some("Sum by month in `report.rs`".into());
    let view = TaskStepView::of(&step, &StepFlowRows::default(), &StepSetNames::default()).unwrap();

    let rendered = ContextRenderer.render_steps(&[view], &[], None, &mut ComponentReferences::new(None));

    assert!(rendered.contains("Sum by month in `report.rs`"), "{rendered}");
    assert!(!rendered.contains("Why the totals matter"), "{rendered}");
}
