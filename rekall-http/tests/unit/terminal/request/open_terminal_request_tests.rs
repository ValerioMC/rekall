use rekall_core::knowledge::PageDiscussionTarget;
use rekall_kernel::Id;

use super::*;

fn parsed(json: &str) -> OpenTerminalRequest {
    serde_json::from_str(json).unwrap()
}

#[test]
fn a_request_without_a_mode_opens_a_work_terminal() {
    assert_eq!(parsed("{}").mode().unwrap(), TerminalMode::Work);
}

#[test]
fn both_planning_names_open_the_same_plan_session() {
    for json in [r#"{"mode":"PLAN"}"#, r#"{"mode":"PLAN_FLOW"}"#] {
        let request = parsed(json);
        assert_eq!(request.mode, Some(TerminalModeName::Plan));
        assert_eq!(request.mode().unwrap(), TerminalMode::Plan);
    }
}

#[test]
fn an_unknown_planning_name_is_rejected() {
    assert!(serde_json::from_str::<OpenTerminalRequest>(r#"{"mode":"PLAN_OTHER"}"#).is_err());
}

#[test]
fn a_replan_carries_the_request_as_what_the_plan_missed_unless_it_is_blank() {
    assert_eq!(parsed(r#"{"mode":"REPLAN"}"#).mode().unwrap(), TerminalMode::Replan { message: None });
    assert_eq!(
        parsed(r#"{"mode":"REPLAN","request":"cover the export"}"#).mode().unwrap(),
        TerminalMode::Replan { message: Some("cover the export".into()) }
    );
    assert_eq!(parsed(r#"{"mode":"REPLAN","request":"  "}"#).mode().unwrap(), TerminalMode::Replan { message: None });
}

#[test]
fn a_revise_request_evaluates_the_pending_thread_whatever_else_it_carries() {
    assert_eq!(parsed(r#"{"mode":"REVISE"}"#).mode().unwrap(), TerminalMode::Revise);
    assert_eq!(parsed(r#"{"mode":"REVISE","request":"ignored"}"#).mode().unwrap(), TerminalMode::Revise);
}

#[test]
fn a_refine_request_goes_through_the_task_whatever_else_it_carries() {
    assert_eq!(parsed(r#"{"mode":"REFINE"}"#).mode().unwrap(), TerminalMode::Refine);
    assert_eq!(parsed(r#"{"mode":"REFINE","request":"ignored"}"#).mode().unwrap(), TerminalMode::Refine);
}

#[test]
fn a_refine_command_retains_the_selected_provider_and_its_options() {
    let target = TerminalTarget::Task(Id::random());
    let codex = parsed(r#"{"mode":"REFINE","provider":"CODEX","model":"gpt-test","effort":"high"}"#).command(target).unwrap();
    let claude = parsed(r#"{"mode":"REFINE","provider":"CLAUDE","kind":"CHAT","model":"sonnet"}"#).command(target).unwrap();

    assert_eq!((codex.target, codex.mode, codex.provider, codex.kind), (target, TerminalMode::Refine, SessionProvider::Codex, SessionKind::Terminal));
    assert_eq!((codex.model.as_deref(), codex.effort.as_deref(), codex.skip_permissions), (Some("gpt-test"), Some("high"), false));
    assert_eq!((claude.target, claude.mode, claude.provider, claude.kind), (target, TerminalMode::Refine, SessionProvider::Claude, SessionKind::Chat));
    assert_eq!(claude.model.as_deref(), Some("sonnet"));
}

#[test]
fn a_discuss_request_talks_the_task_over_whatever_else_it_carries() {
    assert_eq!(parsed(r#"{"mode":"DISCUSS"}"#).mode().unwrap(), TerminalMode::Discuss);
    assert_eq!(parsed(r#"{"mode":"DISCUSS","request":"ignored"}"#).mode().unwrap(), TerminalMode::Discuss);
}

#[test]
fn a_rewrite_request_names_its_style_whatever_else_it_carries() {
    assert_eq!(parsed(r#"{"mode":"REWRITE_FIX"}"#).mode().unwrap(), TerminalMode::Rewrite { style: RewriteStyle::Fix });
    assert_eq!(
        parsed(r#"{"mode":"REWRITE_RESTRUCTURE","request":"ignored"}"#).mode().unwrap(),
        TerminalMode::Rewrite { style: RewriteStyle::Restructure }
    );
}

#[test]
fn a_generate_request_needs_something_to_generate() {
    assert!(parsed(r#"{"mode":"GENERATE","request":"  "}"#).mode().is_err());
    assert_eq!(
        parsed(r#"{"mode":"GENERATE","request":"the order flow"}"#).mode().unwrap(),
        TerminalMode::Generate { request: "the order flow".into(), kinds: vec![] }
    );
}

#[test]
fn generate_kinds_are_read_in_order_once_each_and_an_unknown_one_is_refused() {
    let asked = parsed(r#"{"mode":"GENERATE","request":"x","kinds":["state","sequence","state"]}"#);
    assert_eq!(asked.mode().unwrap(), TerminalMode::Generate { request: "x".into(), kinds: vec![DiagramKind::State, DiagramKind::Sequence] });
    assert!(parsed(r#"{"mode":"GENERATE","request":"x","kinds":["uml"]}"#).mode().is_err());
}

#[test]
fn an_explain_request_needs_something_to_explain() {
    assert!(parsed(r#"{"mode":"EXPLAIN"}"#).mode().is_err());
    assert_eq!(parsed(r#"{"mode":"EXPLAIN","request":"checkout"}"#).mode().unwrap(), TerminalMode::Explain { request: "checkout".into() });
}

#[test]
fn a_reconcile_request_names_a_diagram_by_its_id() {
    let id = Id::random();
    let request = parsed(&format!(r#"{{"mode":"RECONCILE_DIAGRAM","diagramId":" {id} "}}"#));
    assert_eq!(request.mode().unwrap(), TerminalMode::ReconcileDiagram { diagram_id: id });
    assert!(matches!(parsed(r#"{"mode":"RECONCILE_DIAGRAM"}"#).mode(), Err(RekallError::IllegalArgument(_))));
    assert!(matches!(parsed(r#"{"mode":"RECONCILE_DIAGRAM","diagramId":"order-flow"}"#).mode(), Err(RekallError::IllegalArgument(_))));
}

#[test]
fn an_ask_step_names_the_diagram_the_step_and_the_question() {
    let id = rekall_kernel::Id::random();
    let request = parsed(&format!(r##"{{"mode":"ASK_STEP","diagramId":"{id}","walkthroughStep":" 1#3 ","request":" Why here? "}}"##));
    assert_eq!(request.mode().unwrap(), TerminalMode::AskStep { diagram_id: id, step: "1#3".into(), question: "Why here?".into() });
    for refused in [
        format!(r##"{{"mode":"ASK_STEP","diagramId":"{id}","request":"Why?"}}"##),
        format!(r##"{{"mode":"ASK_STEP","diagramId":"{id}","walkthroughStep":"step 3","request":"Why?"}}"##),
        format!(r##"{{"mode":"ASK_STEP","diagramId":"{id}","walkthroughStep":"#3","request":"  "}}"##),
        format!(r##"{{"mode":"ASK_STEP","diagramId":"{id}","walkthroughStep":"#3","request":"{}"}}"##, "x".repeat(501)),
        r##"{"mode":"ASK_STEP","walkthroughStep":"#3","request":"Why?"}"##.to_string(),
    ] {
        assert!(matches!(parsed(&refused).mode(), Err(RekallError::IllegalArgument(_))), "{refused}");
    }
}

#[test]
fn an_inventory_request_opens_an_inventory_terminal() {
    assert_eq!(parsed(r#"{"mode":"INVENTORY"}"#).mode().unwrap(), TerminalMode::Inventory);
}

#[test]
fn a_scan_components_request_opens_a_scan_components_terminal() {
    assert_eq!(parsed(r#"{"mode":"SCAN_COMPONENTS"}"#).mode().unwrap(), TerminalMode::ScanComponents);
}

#[test]
fn an_autoconfigure_request_opens_an_autoconfigure_terminal() {
    assert_eq!(parsed(r#"{"mode":"AUTOCONFIGURE"}"#).mode().unwrap(), TerminalMode::Autoconfigure);
}

#[test]
fn a_consolidate_request_opens_a_consolidate_terminal() {
    assert_eq!(parsed(r#"{"mode":"CONSOLIDATE"}"#).mode().unwrap(), TerminalMode::Consolidate);
}

#[test]
fn a_blueprint_request_opens_a_blueprint_terminal() {
    assert_eq!(parsed(r#"{"mode":"BLUEPRINT"}"#).mode().unwrap(), TerminalMode::Blueprint);
}

#[test]
fn an_assess_request_names_the_advisory_by_its_ghsa_id() {
    assert_eq!(
        parsed(r#"{"mode":"ASSESS","advisory":"ghsa-JFH8-c2jp-5v3q"}"#).mode().unwrap(),
        TerminalMode::Assess { advisory: "GHSA-jfh8-c2jp-5v3q".into() }
    );
    assert!(parsed(r#"{"mode":"ASSESS"}"#).mode().is_err());
    assert!(parsed(r#"{"mode":"ASSESS","advisory":"GHSA-aaaa-aaaa-aaaa\r/exit"}"#).mode().is_err(), "only a GHSA id reaches the prompt");
}

#[test]
fn an_assess_all_request_names_no_advisory() {
    assert_eq!(parsed(r#"{"mode":"ASSESS_ALL","advisory":"GHSA-aaaa-aaaa-aaaa"}"#).mode().unwrap(), TerminalMode::AssessAll);
}

#[test]
fn the_command_carries_the_target_and_reads_a_missing_skip_as_no() {
    let target = TerminalTarget::Task(Id::random());
    let command = parsed(r#"{"model":"sonnet"}"#).command(target).unwrap();
    assert_eq!(command.target, target);
    assert!(!command.skip_permissions);
    assert_eq!(command.model.as_deref(), Some("sonnet"));
    assert_eq!(command.mode, TerminalMode::Work);
}

#[test]
fn a_request_without_a_kind_opens_a_terminal_session() {
    let target = TerminalTarget::Task(Id::random());

    assert_eq!(parsed("{}").command(target).unwrap().kind, SessionKind::Terminal);
    assert_eq!(parsed(r#"{"kind":"CHAT"}"#).command(target).unwrap().kind, SessionKind::Chat);
}

#[test]
fn an_enrich_request_covers_the_task_or_the_step_it_numbers_from_one() {
    assert_eq!(parsed(r#"{"mode":"ENRICH"}"#).mode().unwrap(), TerminalMode::Enrich { step: None });
    assert_eq!(parsed(r#"{"mode":"ENRICH","step":3}"#).mode().unwrap(), TerminalMode::Enrich { step: Some(3) });
    assert!(parsed(r#"{"mode":"ENRICH","step":0}"#).mode().is_err());
}

#[test]
fn a_harvest_request_scans_the_projects_tasks_whatever_else_it_carries() {
    assert_eq!(parsed(r#"{"mode":"HARVEST","step":3}"#).mode().unwrap(), TerminalMode::Harvest);
}

#[test]
fn knowledge_page_discussion_takes_one_typed_page_or_change() {
    let id = Id::random();
    let page = parsed(&format!(r#"{{"mode":"DISCUSS_PAGE","discussion":{{"kind":"page","id":"{id}"}}}}"#));
    let change = parsed(&format!(r#"{{"mode":"DISCUSS_PAGE","discussion":{{"kind":"change","id":"{id}"}}}}"#));

    assert_eq!(page.mode().unwrap(), TerminalMode::DiscussPage { target: PageDiscussionTarget::Page { id } });
    assert_eq!(change.mode().unwrap(), TerminalMode::DiscussPage { target: PageDiscussionTarget::Change { id } });
}

#[test]
fn knowledge_page_discussion_refuses_a_missing_or_malformed_target() {
    assert!(matches!(parsed(r#"{"mode":"DISCUSS_PAGE"}"#).mode(), Err(RekallError::IllegalArgument(_))));
    assert!(serde_json::from_str::<OpenTerminalRequest>(r#"{"mode":"DISCUSS_PAGE","discussion":{"kind":"page","id":"nope"}}"#).is_err());
    assert!(serde_json::from_str::<OpenTerminalRequest>(r#"{"mode":"DISCUSS_PAGE","discussion":{"kind":"task","id":"x"}}"#).is_err());
}

#[test]
fn knowledge_page_discussion_leaves_the_task_discuss_mode_as_it_was() {
    assert_eq!(parsed(r#"{"mode":"DISCUSS"}"#).mode().unwrap(), TerminalMode::Discuss);
}

#[test]
fn a_knowledge_discussion_request_needs_no_other_field() {
    assert_eq!(parsed(r#"{"mode":"DISCUSS_KNOWLEDGE"}"#).mode().unwrap(), TerminalMode::DiscussKnowledge);
}

#[test]
fn a_principle_discussion_carries_its_place_and_the_request_as_its_idea() {
    let request = parsed(r#"{"mode":"DISCUSS_PRINCIPLE","request":" Order lists ","principle":{"language":"Rust","framework":"SeaORM","topic":"Methods"}}"#);

    let seed = PrincipleSeed { language: Some("Rust".into()), framework: Some("SeaORM".into()), topic: Some("Methods".into()), idea: Some("Order lists".into()) };
    assert_eq!(request.mode().unwrap(), TerminalMode::DiscussPrinciple { seed });
}

#[test]
fn a_principle_discussion_reads_blank_values_as_absent() {
    let bare = parsed(r#"{"mode":"DISCUSS_PRINCIPLE"}"#);
    let blank = parsed(r#"{"mode":"DISCUSS_PRINCIPLE","request":"  ","principle":{"language":" ","framework":"","topic":" "}}"#);

    for request in [bare, blank] {
        assert_eq!(request.mode().unwrap(), TerminalMode::DiscussPrinciple { seed: PrincipleSeed::default() });
    }
}

#[test]
fn a_principle_discussion_refuses_a_framework_without_its_language() {
    let refused = parsed(r#"{"mode":"DISCUSS_PRINCIPLE","principle":{"language":" ","framework":"Axum"}}"#).mode();

    assert!(matches!(refused, Err(RekallError::IllegalArgument(message)) if message.contains("`principle.language`")));
}
