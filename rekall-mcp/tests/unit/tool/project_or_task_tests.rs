use rekall_core::ProjectRef;

use super::*;

fn target(anchors: &str) -> Result<ProjectOrTask, ToolError> {
    ProjectOrTask::from(&Anchor::parse_all(Some(anchors)).unwrap())
}

#[test]
fn a_project_or_a_task_names_the_target_and_nothing_else_does() {
    let project = target("project:vega").unwrap();
    let task = target("project:vega task:report").unwrap();

    assert_eq!((project.project, project.task_code), (Some(ProjectRef::bare("vega")), None));
    assert_eq!((task.project, task.task_code.as_deref()), (Some(ProjectRef::bare("vega")), Some("report")));
    assert!(target("company:acme").is_err());
}
