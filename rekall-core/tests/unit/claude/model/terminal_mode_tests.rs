use rekall_diagram::DiagramKind;
use rekall_kernel::Id;

use super::*;

const ANCHORS: &str = "task:REPORT-BUILDER";

#[test]
fn a_work_terminal_loads_the_task() {
    assert_eq!(TerminalMode::Work.first_line(ANCHORS), "/rk task:REPORT-BUILDER");
}

#[test]
fn a_plan_terminal_asks_the_session_to_plan_the_task() {
    assert_eq!(TerminalMode::Plan.first_line(ANCHORS), "/rk task:REPORT-BUILDER plan");
    assert_eq!(TerminalMode::Plan.to_string(), "PLAN");
    assert_eq!(serde_json::to_string(&TerminalMode::Plan).unwrap(), r#""PLAN""#);
    assert!(!TerminalMode::Plan.follows_steps());
}

#[test]
fn a_replan_terminal_asks_the_session_to_redesign_the_steps_and_follows_no_step() {
    let mode = TerminalMode::Replan { message: None };
    assert_eq!(mode.first_line(ANCHORS), "/rk task:REPORT-BUILDER replan");
    assert!(!mode.follows_steps());
    assert_eq!(mode.to_string(), "REPLAN");
}

#[test]
fn a_revise_terminal_asks_the_session_to_evaluate_the_pending_thread_and_can_follow_steps() {
    assert_eq!(TerminalMode::Revise.first_line(ANCHORS), "/rk task:REPORT-BUILDER revise");
    assert!(TerminalMode::Revise.follows_steps() && !TerminalMode::Revise.works_on_a_project());
    assert_eq!(TerminalMode::Revise.to_string(), "REVISE");
}

#[test]
fn a_refine_terminal_asks_the_session_to_go_through_the_task_and_follows_no_step() {
    assert_eq!(TerminalMode::Refine.first_line(ANCHORS), "/rk task:REPORT-BUILDER refine");
    assert!(!TerminalMode::Refine.follows_steps() && !TerminalMode::Refine.works_on_a_project());
    assert_eq!(TerminalMode::Refine.to_string(), "REFINE");
}

#[test]
fn a_discuss_terminal_asks_the_session_to_discuss_the_task_and_follows_no_step() {
    assert_eq!(TerminalMode::Discuss.first_line(ANCHORS), "/rk task:REPORT-BUILDER discuss");
    assert!(!TerminalMode::Discuss.follows_steps() && !TerminalMode::Discuss.works_on_a_project());
    assert_eq!(TerminalMode::Discuss.to_string(), "DISCUSS");
}

#[test]
fn discussion_and_refinement_leave_the_running_marker_alone() {
    assert!([TerminalMode::Discuss, TerminalMode::Refine].iter().all(|mode| !mode.marks_running_in_terminal()));
    assert!([TerminalMode::Work, TerminalMode::Plan, TerminalMode::Revise].iter().all(TerminalMode::marks_running_in_terminal));
}

#[test]
fn a_rewrite_terminal_names_the_style_and_follows_no_step() {
    let fix = TerminalMode::Rewrite { style: RewriteStyle::Fix };
    let restructure = TerminalMode::Rewrite { style: RewriteStyle::Restructure };
    assert_eq!(fix.first_line(ANCHORS), "/rk task:REPORT-BUILDER rewrite fix");
    assert_eq!(restructure.first_line(ANCHORS), "/rk task:REPORT-BUILDER rewrite restructure");
    assert!(!fix.follows_steps() && !fix.works_on_a_project());
    assert_eq!((fix.to_string(), restructure.to_string()), ("REWRITE_FIX".to_string(), "REWRITE_RESTRUCTURE".to_string()));
}

#[test]
fn a_replan_terminal_carries_what_the_plan_missed_as_one_quoted_line() {
    let mode = TerminalMode::Replan { message: Some("Also cover \"export\"\nto csv  ".into()) };
    assert_eq!(mode.first_line(ANCHORS), "/rk task:REPORT-BUILDER replan \"Also cover 'export' to csv\"");
}

#[test]
fn a_generate_terminal_carries_the_request_as_one_quoted_line() {
    let mode = TerminalMode::Generate { request: "How does an order\nget \"paid\"?  ".into(), kinds: vec![] };
    assert_eq!(mode.first_line(ANCHORS), "/rk task:REPORT-BUILDER generate \"How does an order get 'paid'?\"");
    assert!(!mode.follows_steps());
}

#[test]
fn a_generate_terminal_names_the_diagram_types_asked_for() {
    let mode = TerminalMode::Generate { request: "checkout".into(), kinds: vec![DiagramKind::Sequence, DiagramKind::Er] };
    assert_eq!(mode.first_line("project:vega"), "/rk project:vega generate kinds:sequence,er \"checkout\"");
}

#[test]
fn an_explain_terminal_asks_for_a_walkthrough_of_the_request() {
    let mode = TerminalMode::Explain { request: "How an order\nis \"placed\"".into() };
    assert_eq!(mode.first_line("project:vega"), "/rk project:vega explain \"How an order is 'placed'\"");
    assert!(mode.works_on_a_project());
    assert!(!TerminalMode::Plan.works_on_a_project());
}

#[test]
fn a_reconcile_terminal_names_the_diagram_it_brings_back_in_line_with_the_code() {
    let diagram_id = rekall_kernel::Id::random();
    let mode = TerminalMode::ReconcileDiagram { diagram_id };
    assert_eq!(mode.first_line("project:vega"), format!("/rk project:vega reconcile diagram:{diagram_id}"));
    assert!(mode.works_on_a_project() && !mode.follows_steps());
    assert_eq!(mode.to_string(), "RECONCILE_DIAGRAM");
}

#[test]
fn an_ask_terminal_names_the_diagram_the_step_and_the_question_on_one_line() {
    let diagram_id = rekall_kernel::Id::random();
    let mode = TerminalMode::AskStep { diagram_id, step: "1#3".into(), question: "Why is\nthe \"lock\" taken here?".into() };
    assert_eq!(mode.first_line("project:vega"), format!("/rk project:vega ask diagram:{diagram_id} at:1#3 \"Why is the 'lock' taken here?\""));
    assert!(mode.works_on_a_project() && !mode.follows_steps() && !mode.marks_running_in_terminal());
    assert_eq!(mode.to_string(), "ASK_STEP");
}

#[test]
fn an_inventory_terminal_asks_the_session_to_record_the_projects_dependencies() {
    let mode = TerminalMode::Inventory;
    assert_eq!(mode.first_line("project:vega"), "/rk project:vega inventory");
    assert!(mode.works_on_a_project() && !mode.follows_steps());
}

#[test]
fn an_assess_terminal_names_the_advisory_by_its_ghsa_id() {
    let mode = TerminalMode::Assess { advisory: "GHSA-jfh8-c2jp-5v3q".into() };
    assert_eq!(mode.first_line("project:vega"), "/rk project:vega assess advisory:GHSA-jfh8-c2jp-5v3q");
    assert!(mode.works_on_a_project());
}

#[test]
fn an_assess_all_terminal_asks_for_every_advisory_of_the_project_without_naming_one() {
    let mode = TerminalMode::AssessAll;
    assert_eq!(mode.first_line("project:vega"), "/rk project:vega assess");
    assert!(mode.works_on_a_project() && !mode.follows_steps());
    assert_eq!(mode.to_string(), "ASSESS_ALL");
}

#[test]
fn a_scan_components_terminal_works_on_the_project_and_follows_no_step() {
    let mode = TerminalMode::ScanComponents;
    assert_eq!(mode.first_line("project:lightcraft"), "/rk project:lightcraft components");
    assert!(mode.works_on_a_project());
    assert!(!mode.follows_steps());
    assert_eq!(mode.to_string(), "SCAN_COMPONENTS");
}

#[test]
fn an_autoconfigure_terminal_works_on_the_project_and_follows_no_step() {
    let mode = TerminalMode::Autoconfigure;
    assert_eq!(mode.first_line("project:lightcraft"), "/rk project:lightcraft autoconfigure");
    assert!(mode.works_on_a_project() && !mode.follows_steps());
    assert_eq!(mode.to_string(), "AUTOCONFIGURE");
}

#[test]
fn a_consolidate_terminal_works_on_the_project_and_follows_no_step() {
    let mode = TerminalMode::Consolidate;
    assert_eq!(mode.first_line("project:lightcraft"), "/rk project:lightcraft consolidate");
    assert!(mode.works_on_a_project() && !mode.follows_steps());
    assert_eq!(mode.to_string(), "CONSOLIDATE");
}

#[test]
fn a_blueprint_terminal_works_on_the_project_and_follows_no_step() {
    let mode = TerminalMode::Blueprint;
    assert_eq!(mode.first_line("project:lightcraft"), "/rk project:lightcraft blueprint");
    assert!(mode.works_on_a_project() && !mode.follows_steps());
    assert_eq!(mode.to_string(), "BLUEPRINT");
}

#[test]
fn a_mode_goes_to_the_console_under_its_display_name_whatever_it_carries() {
    let generate = TerminalMode::Generate { request: "how checkout charges".into(), kinds: Vec::new() };
    assert_eq!(serde_json::to_string(&generate).unwrap(), "\"GENERATE\"");
    assert_eq!(serde_json::to_string(&TerminalMode::Autoconfigure).unwrap(), "\"AUTOCONFIGURE\"");
}

#[test]
fn a_merge_terminal_asks_the_session_to_resolve_the_branch_and_follows_no_step() {
    assert_eq!(TerminalMode::Merge.first_line(ANCHORS), "/rk task:REPORT-BUILDER merge");
    assert!(!TerminalMode::Merge.follows_steps() && !TerminalMode::Merge.works_on_a_project());
    assert_eq!(TerminalMode::Merge.to_string(), "MERGE");
}

#[test]
fn a_pull_request_merge_terminal_names_the_branch_the_pull_request_targets() {
    let mode = TerminalMode::MergePullRequest { base: "main".into() };

    assert_eq!(mode.first_line(ANCHORS), "/rk task:REPORT-BUILDER merge pull-request base:main");
    assert!(!mode.follows_steps() && !mode.works_on_a_project());
    assert_eq!(mode.to_string(), "MERGE");
}

#[test]
fn an_enrich_terminal_names_the_task_or_one_of_its_steps_and_marks_nothing_running() {
    let task = TerminalMode::Enrich { step: None };
    let step = TerminalMode::Enrich { step: Some(3) };

    assert_eq!(task.first_line("task:VG-12"), "/rk task:VG-12 enrich");
    assert_eq!(step.first_line("task:VG-12"), "/rk task:VG-12 step:3 enrich");
    assert!(!step.follows_steps() && !step.works_on_a_project() && !step.marks_running_in_terminal());
    assert_eq!(step.to_string(), "ENRICH");
}

#[test]
fn a_harvest_terminal_works_on_the_project_and_follows_no_step() {
    let mode = TerminalMode::Harvest;
    assert_eq!(mode.first_line("project:vega"), "/rk project:vega harvest");
    assert!(mode.works_on_a_project() && !mode.follows_steps());
    assert_eq!(mode.to_string(), "HARVEST");
}

#[test]
fn knowledge_page_discussion_names_the_page_or_the_change_and_works_on_the_project_without_marking_work() {
    let id = Id::random();
    let page = TerminalMode::DiscussPage { target: PageDiscussionTarget::Page { id } };
    let change = TerminalMode::DiscussPage { target: PageDiscussionTarget::Change { id } };

    assert_eq!(page.first_line("project:vega"), format!("/rk project:vega discuss page:{id}"));
    assert_eq!(change.first_line("project:vega"), format!("/rk project:vega discuss change:{id}"));
    assert!(page.works_on_a_project() && !page.follows_steps() && !page.marks_running_in_terminal());
    assert_eq!(page.to_string(), "DISCUSS_PAGE");
    assert_eq!(TerminalMode::Discuss.first_line("task:VG-12"), "/rk task:VG-12 discuss");
    assert_eq!(change.page_discussion(), Some(PageDiscussionTarget::Change { id }));
    assert_eq!(TerminalMode::Discuss.page_discussion(), None);
}

#[test]
fn a_knowledge_discussion_names_the_whole_knowledge_base_and_works_on_the_project_without_marking_work() {
    let mode = TerminalMode::DiscussKnowledge;

    assert_eq!(mode.first_line("project:vega"), "/rk project:vega discuss knowledge");
    assert!(mode.works_on_a_project() && !mode.follows_steps() && !mode.marks_running_in_terminal());
    assert_eq!(mode.to_string(), "DISCUSS_KNOWLEDGE");
    assert_eq!(mode.page_discussion(), None);
}

#[test]
fn a_principle_discussion_names_its_place_topic_and_idea_and_works_on_the_project_without_marking_work() {
    let seed = PrincipleSeed { language: Some("Rust".into()), framework: Some("Axum".into()), topic: Some("Errors".into()), idea: Some("One error type".into()) };
    let mode = TerminalMode::DiscussPrinciple { seed: seed.clone() };

    assert_eq!(mode.first_line("project:vega"), r#"/rk project:vega discuss principle language:"Rust" framework:"Axum" topic:"Errors" idea:"One error type""#);
    assert!(mode.works_on_a_project() && !mode.follows_steps() && !mode.marks_running_in_terminal());
    assert_eq!(mode.to_string(), "DISCUSS_PRINCIPLE");
    assert_eq!(mode.page_discussion(), None);
    assert_eq!(mode.principle_seed(), Some(seed));
    assert_eq!(TerminalMode::DiscussKnowledge.principle_seed(), None);
}

#[test]
fn a_principle_discussion_with_nothing_given_leaves_every_term_out() {
    let mode = TerminalMode::DiscussPrinciple { seed: PrincipleSeed::default() };

    assert_eq!(mode.first_line("project:vega"), "/rk project:vega discuss principle");
}

#[test]
fn no_value_of_a_principle_discussion_can_end_the_prompt_or_pass_the_cap() {
    let quoted = PrincipleSeed { topic: Some("Err\"ors".into()), idea: Some("never \"unwrap\"\r\n/exit".into()), ..Default::default() };
    let long = PrincipleSeed { idea: Some("x".repeat(REQUEST_MAX_CHARACTERS + 1)), ..Default::default() };

    let line = TerminalMode::DiscussPrinciple { seed: quoted }.first_line("project:vega");
    let capped = TerminalMode::DiscussPrinciple { seed: long }.first_line("project:vega");

    assert_eq!(line, r#"/rk project:vega discuss principle topic:"Err'ors" idea:"never 'unwrap' /exit""#);
    assert_eq!(capped.matches('x').count(), REQUEST_MAX_CHARACTERS);
}
