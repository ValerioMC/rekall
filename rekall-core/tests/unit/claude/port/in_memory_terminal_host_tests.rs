use super::*;

fn opening(mode: TerminalMode) -> TerminalOpening {
    TerminalOpening {
        target: TerminalTarget::Task(Id::random()),
        provider: SessionProvider::Claude,
        skip_permissions: false,
        model: None,
        effort: None,
        mode,
        kind: SessionKind::Terminal,
    }
}

#[tokio::test]
async fn a_plan_session_reports_works_steps_false() {
    let host = InMemoryTerminalHost::new();

    let view = host.open(opening(TerminalMode::Plan)).await.unwrap();

    assert!(!view.works_steps);
}

#[tokio::test]
async fn a_work_session_reports_works_steps_true() {
    let host = InMemoryTerminalHost::new();

    let view = host.open(opening(TerminalMode::Work)).await.unwrap();

    assert!(view.works_steps);
}

#[tokio::test]
async fn a_renewed_session_reports_works_steps_true() {
    let host = InMemoryTerminalHost::new();
    let planning = host.open(opening(TerminalMode::Plan)).await.unwrap();

    let renewed = host.renew(planning.id, None).await.unwrap();

    assert!(renewed.works_steps);
}

#[tokio::test]
async fn a_session_view_serializes_works_steps_in_camel_case() {
    let view = InMemoryTerminalHost::session_on(TerminalTarget::Project(Id::random()), SessionKind::Terminal);

    let json = serde_json::to_value(&view).unwrap();

    assert_eq!(json["worksSteps"], serde_json::json!(true));
}
