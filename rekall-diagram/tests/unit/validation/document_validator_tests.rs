use serde_json::{json, Value};

use super::*;
use crate::format::DocumentCodec;

fn document(sheets: Value) -> DiagramDocument {
    DocumentCodec::from_value(json!({ "sheets": sheets })).unwrap()
}

fn paths(result: Result<(), DocumentViolations>) -> Vec<String> {
    result.unwrap_err().0.into_iter().map(|violation| violation.path).collect()
}

const CHECKOUT: &str = "sequenceDiagram\n  participant S as OrderService\n  U->>S: place\n  S-->>U: done";

#[test]
fn a_sheet_linking_its_participants_and_messages_passes() {
    let valid = document(json!([{
        "title": "Checkout",
        "mermaid": CHECKOUT,
        "links": {
            "S": [{ "file": "src/order.rs", "startLine": 10, "endLine": 80, "symbol": "OrderService" }],
            "#2": [{ "file": "src/order.rs", "startLine": 70 }]
        }
    }]));
    assert_eq!(DocumentValidator::validate(&valid), Ok(()));
}

#[test]
fn a_diagram_has_between_one_and_eight_sheets() {
    assert_eq!(paths(DocumentValidator::validate(&document(json!([])))), vec!["sheets"]);
    let nine: Vec<Value> = (0..9).map(|_| json!({ "mermaid": "pie\n \"a\": 1" })).collect();
    assert_eq!(paths(DocumentValidator::validate(&document(Value::Array(nine)))), vec!["sheets"]);
}

#[test]
fn the_mermaid_has_to_declare_a_known_type() {
    let broken = document(json!([{ "mermaid": "  " }, { "mermaid": "A --> B" }]));
    assert_eq!(paths(DocumentValidator::validate(&broken)), vec!["sheets[0].mermaid", "sheets[1].mermaid"]);
}

#[test]
fn every_link_has_to_name_something_the_sheet_draws() {
    let broken = document(json!([{
        "mermaid": CHECKOUT,
        "links": {
            "Ghost": [{ "file": "a.rs" }],
            "#3": [{ "file": "a.rs" }],
            "#x": [{ "file": "a.rs" }]
        }
    }]));
    assert_eq!(
        paths(DocumentValidator::validate(&broken)),
        vec![r##"sheets[0].links["#3"]"##, r##"sheets[0].links["#x"]"##, r#"sheets[0].links["Ghost"]"#]
    );
}

#[test]
fn message_numbers_belong_to_sequences_only() {
    let broken = document(json!([{ "mermaid": "flowchart LR\n A-->B", "links": { "#1": [{ "file": "a.rs" }] } }]));
    assert_eq!(paths(DocumentValidator::validate(&broken)), vec![r##"sheets[0].links["#1"]"##]);
}

#[test]
fn a_type_mermaid_draws_by_itself_carries_no_links() {
    let broken = document(json!([{ "mermaid": "mindmap\n  root", "links": { "root": [{ "file": "a.rs" }] } }]));
    assert_eq!(paths(DocumentValidator::validate(&broken)), vec!["sheets[0].links"]);
}

#[test]
fn spans_are_checked_where_they_sit() {
    let broken = document(json!([{
        "mermaid": "flowchart LR\n A-->B",
        "links": {
            "A": [{ "file": " ", "startLine": 0 }, { "file": "a.rs", "endLine": 3 }],
            "B": []
        }
    }]));
    assert_eq!(
        paths(DocumentValidator::validate(&broken)),
        vec![
            r#"sheets[0].links["A"][0].file"#,
            r#"sheets[0].links["A"][0].startLine"#,
            r#"sheets[0].links["A"][1].endLine"#,
            r#"sheets[0].links["B"]"#
        ]
    );
}

const ORDER_FLOW: &str = "sequenceDiagram\n  participant C as OrderController\n  participant S as OrderService\n  participant P as Stripe\n  C->>+S: place(order)\n  S->>+P: charge(card)\n  P-->>-S: receipt\n  S-->>-C: order";

#[test]
fn a_walkthrough_naming_its_external_systems_and_opening_another_sequence_passes() {
    let valid = document(json!([
        {
            "mermaid": ORDER_FLOW,
            "walkthrough": {
                "external": ["P"],
                "messages": {
                    "#1": { "explain": "The controller hands the order on.", "input": "{ \"sku\": 7 }", "opens": 1 },
                    "#4": { "output": "201 Created" }
                }
            }
        },
        { "mermaid": "sequenceDiagram\n  S->>S: validate" }
    ]));
    assert_eq!(DocumentValidator::validate(&valid), Ok(()));
    assert!(valid.has_walkthrough());
}

#[test]
fn only_a_sequence_plays_as_a_walkthrough() {
    let broken = document(json!([{ "mermaid": "flowchart LR\n A-->B", "walkthrough": {} }]));
    assert_eq!(paths(DocumentValidator::validate(&broken)), vec!["sheets[0].walkthrough"]);
}

#[test]
fn a_walkthrough_speaks_of_participants_and_messages_the_sequence_has() {
    let broken = document(json!([{
        "mermaid": ORDER_FLOW,
        "walkthrough": {
            "external": ["Ghost"],
            "messages": { "#9": { "explain": "x" }, "C": { "explain": "x" }, "#2": {} }
        }
    }]));
    assert_eq!(
        paths(DocumentValidator::validate(&broken)),
        vec![
            "sheets[0].walkthrough.external[0]",
            r##"sheets[0].walkthrough.messages["#2"]"##,
            r##"sheets[0].walkthrough.messages["#9"]"##,
            r#"sheets[0].walkthrough.messages["C"]"#
        ]
    );
}

#[test]
fn a_message_opens_another_sequence_sheet_that_exists() {
    let opening = |target: usize| {
        document(json!([
            { "mermaid": ORDER_FLOW, "walkthrough": { "messages": { "#1": { "opens": target } } } },
            { "mermaid": "pie\n \"a\": 1" }
        ]))
    };
    for target in [0, 1, 2] {
        assert_eq!(paths(DocumentValidator::validate(&opening(target))), vec![r##"sheets[0].walkthrough.messages["#1"].opens"##], "opens {target}");
    }
}

#[test]
fn walkthrough_texts_have_a_ceiling() {
    let broken = document(json!([{
        "mermaid": ORDER_FLOW,
        "walkthrough": { "messages": { "#1": { "explain": "x".repeat(1_001), "output": "y".repeat(2_001) } } }
    }]));
    assert_eq!(
        paths(DocumentValidator::validate(&broken)),
        vec![r##"sheets[0].walkthrough.messages["#1"].explain"##, r##"sheets[0].walkthrough.messages["#1"].output"##]
    );
}

fn with_scenario(scenario: Value) -> DiagramDocument {
    DocumentCodec::from_value(json!({ "scenario": scenario, "sheets": [{ "mermaid": CHECKOUT }] })).unwrap()
}

const DRAG_STEP: &str = "In the Plan tab of RK-12 you drag step 4 above step 2";

#[test]
fn a_session_diagram_without_a_scenario_is_refused_static_or_walked() {
    let static_sheet = document(json!([{ "mermaid": "flowchart LR\n A-->B" }]));
    let walked = document(json!([{ "mermaid": CHECKOUT, "walkthrough": { "messages": { "#1": { "explain": "places it" } } } }]));
    assert_eq!(paths(DocumentValidator::validate_generated(&static_sheet)), vec!["scenario"]);
    assert_eq!(paths(DocumentValidator::validate_generated(&walked)), vec!["scenario", "explanation"]);
}

#[test]
fn an_imported_diagram_without_a_scenario_passes() {
    assert_eq!(DocumentValidator::validate(&document(json!([{ "mermaid": CHECKOUT }]))), Ok(()));
}

#[test]
fn a_scenario_fills_its_three_fields() {
    let complete = with_scenario(json!({ "situation": DRAG_STEP, "example": "step 4 moves to position 2", "outcome": "steps 1, 4, 2, 3" }));
    assert_eq!(DocumentValidator::validate_generated(&complete), Ok(()));
    let blank = with_scenario(json!({ "situation": DRAG_STEP, "example": "  ", "outcome": "" }));
    assert_eq!(paths(DocumentValidator::validate_generated(&blank)), vec!["scenario.example", "scenario.outcome"]);
}

#[test]
fn a_scenario_field_has_a_ceiling() {
    let long = with_scenario(json!({ "situation": "s".repeat(1_001), "example": "e", "outcome": "o" }));
    assert_eq!(paths(DocumentValidator::validate(&long)), vec!["scenario.situation"]);
}

const CONNECTIONS_ANSWER: &str = "A connection is bound once and its secret is only ever handed to a terminal through a short-lived broker session.";

fn walked(explanation: Value) -> DiagramDocument {
    DocumentCodec::from_value(json!({
        "scenario": { "situation": DRAG_STEP, "example": "step 4 moves to position 2", "outcome": "steps 1, 4, 2, 3" },
        "explanation": explanation,
        "sheets": [
            { "mermaid": ORDER_FLOW, "walkthrough": { "messages": { "#1": { "explain": "hands the order on" } } } },
            { "mermaid": "flowchart LR\n A-->B" }
        ]
    }))
    .unwrap()
}

fn chapter(sheet: usize, from: u32, to: u32) -> Value {
    json!({ "title": "Charge the card", "summary": "The service charges before it stores.", "sheet": sheet, "fromMessage": from, "toMessage": to })
}

#[test]
fn a_session_walkthrough_with_an_answer_invariants_and_chapters_passes() {
    let valid = walked(json!({
        "answer": CONNECTIONS_ANSWER,
        "invariants": ["No column holds a raw credential."],
        "chapters": [chapter(0, 1, 2), chapter(0, 3, 4)]
    }));
    assert_eq!(DocumentValidator::validate_generated(&valid), Ok(()));
}

#[test]
fn a_session_walkthrough_without_chapters_is_refused() {
    let flat = walked(json!({ "answer": CONNECTIONS_ANSWER }));
    assert_eq!(paths(DocumentValidator::validate_generated(&flat)), vec!["explanation.chapters"]);
}

#[test]
fn a_static_session_diagram_needs_no_explanation() {
    let static_sheet = with_scenario(json!({ "situation": DRAG_STEP, "example": "e", "outcome": "o" }));
    assert_eq!(DocumentValidator::validate_generated(&static_sheet), Ok(()));
}

#[test]
fn a_stored_walkthrough_without_an_explanation_still_validates() {
    let older = document(json!([{ "mermaid": ORDER_FLOW, "walkthrough": { "messages": { "#1": { "explain": "x" } } } }]));
    assert_eq!(DocumentValidator::validate(&older), Ok(()));
}

#[test]
fn an_explanation_answers_in_text_with_capped_invariants() {
    let mut invariants: Vec<Value> = (0..8).map(|_| json!("holds")).collect();
    invariants[1] = json!("  ");
    invariants[2] = json!("i".repeat(401));
    invariants.push(json!("ninth"));
    let broken = walked(json!({ "answer": " ", "invariants": invariants, "chapters": [chapter(0, 1, 1)] }));
    assert_eq!(
        paths(DocumentValidator::validate_generated(&broken)),
        vec!["explanation.answer", "explanation.invariants", "explanation.invariants[1]", "explanation.invariants[2]"]
    );
    let long = walked(json!({ "answer": "a".repeat(4_001), "chapters": [chapter(0, 1, 1)] }));
    assert_eq!(paths(DocumentValidator::validate_generated(&long)), vec!["explanation.answer"]);
}

#[test]
fn a_chapter_covers_messages_its_sequence_sheet_sends() {
    let broken = walked(json!({
        "answer": CONNECTIONS_ANSWER,
        "chapters": [chapter(0, 0, 1), chapter(0, 3, 2), chapter(0, 2, 5), chapter(1, 1, 1), chapter(7, 1, 1)]
    }));
    assert_eq!(
        paths(DocumentValidator::validate_generated(&broken)),
        vec![
            "explanation.chapters[0].fromMessage",
            "explanation.chapters[1].toMessage",
            "explanation.chapters[2].toMessage",
            "explanation.chapters[3].sheet",
            "explanation.chapters[4].sheet"
        ]
    );
}

#[test]
fn a_chapter_has_a_title_and_summary_within_their_ceilings() {
    let broken = walked(json!({
        "answer": CONNECTIONS_ANSWER,
        "chapters": [{ "title": "t".repeat(161), "summary": "", "fromMessage": 1, "toMessage": 1 }]
    }));
    assert_eq!(paths(DocumentValidator::validate_generated(&broken)), vec!["explanation.chapters[0].title", "explanation.chapters[0].summary"]);
}

#[test]
fn an_explanation_has_at_most_twelve_chapters() {
    let chapters: Vec<Value> = (0..13).map(|_| chapter(0, 1, 1)).collect();
    let broken = walked(json!({ "answer": CONNECTIONS_ANSWER, "chapters": chapters }));
    assert_eq!(paths(DocumentValidator::validate_generated(&broken)), vec!["explanation.chapters"]);
}

const TIMELINE: &str = "sequenceDiagram
  participant U as EventsTab
  participant A as TimelineApi
  participant S as EventsService
  participant C as ConnectorClient
  U->>A: GET /timeline
  A->>S: load(query)
  S->>C: fetch(logbook page)
  C-->>S: LogEntryPage
  S->>C: fetch(telecommand page)
  C-->>S: TelecommandPage
  loop every page
    S->>C: fetch(event log page)
    C-->>S: EventLogPage
  end
  S-->>A: TimelineResponse
  alt connector down
    C--xS: 503 connector.not_configured
  end";

fn timeline_explanation() -> Value {
    json!({
        "answer": "The service reads every source in turn [[chapter:2]] and a failing source only empties its lanes [[chapter:3]].",
        "provenance": "SA-53 · SA-57 · SA-59",
        "invariants": [
            "Events are ordered by (time, id).",
            { "text": "The caller's XMM access is checked before any source is read.", "steps": ["#2"] }
        ],
        "chapters": [
            { "title": "Accept the query", "summary": "The API turns the dates into a period.", "fromMessage": 1, "toMessage": 2 },
            {
                "title": "Read each source",
                "summary": "One page loop per source.",
                "fromMessage": 3,
                "toMessage": 8,
                "variants": [
                    { "name": "Überlog", "fromMessage": 3, "toMessage": 4 },
                    { "name": "Telecommands", "fromMessage": 5, "toMessage": 6 },
                    { "name": "Event log", "fromMessage": 7, "toMessage": 8 }
                ],
                "differences": [{ "topic": "Paging", "text": "Überlog pages by keyset, the others by OFFSET.", "steps": ["#3", "#5"] }]
            },
            { "title": "When it goes wrong", "summary": "A source that fails leaves its lanes unavailable.", "fromMessage": 10, "toMessage": 10, "kind": "failure" }
        ],
        "terms": [{ "term": "DFP", "aliases": ["data platform"], "definition": "The data platform the connectors read through Trino." }],
        "objects": [
            { "name": "TimelineQuery", "what": "The dates and lanes asked for.", "example": "25 April 2026, all lanes", "runtime": "browser", "createdAt": "#1", "usedAt": ["#2"] },
            { "name": "Period", "what": "A half-open UTC window.", "createdAt": "#2", "usedAt": ["#3", "#5", "#7", "1#1"] }
        ]
    })
}

fn timeline_walkthrough() -> Value {
    json!({
        "messages": {
            "#1": { "explain": "The engineer picks 25 April 2026." },
            "#10": { "explain": "The connector is not configured.", "raisedAt": "#3" }
        },
        "loops": { "#7": { "passes": 3, "note": "1,000 + 1,000 + 624 rows; offset 0, 1,000, 2,000" } }
    })
}

fn timeline(explanation: Value, walkthrough: Value) -> DiagramDocument {
    DocumentCodec::from_value(json!({
        "scenario": { "situation": "An XMM engineer opens the timeline", "example": "25 April 2026", "outcome": "3,289 events" },
        "explanation": explanation,
        "sheets": [
            { "mermaid": TIMELINE, "walkthrough": walkthrough },
            { "mermaid": "sequenceDiagram\n  S->>S: validate(period)" }
        ]
    }))
    .unwrap()
}

fn explained(explanation: Value) -> DiagramDocument {
    timeline(explanation, timeline_walkthrough())
}

#[test]
fn a_walkthrough_with_every_new_field_passes() {
    assert_eq!(DocumentValidator::validate_generated(&explained(timeline_explanation())), Ok(()));
}

#[test]
fn a_step_reference_names_a_message_of_an_existing_sequence() {
    let mut explanation = timeline_explanation();
    explanation["objects"][0]["createdAt"] = json!("#99");
    explanation["objects"][1]["usedAt"] = json!(["7#1", "1#2", "3"]);
    assert_eq!(
        paths(DocumentValidator::validate_generated(&explained(explanation))),
        vec![
            "explanation.objects[0].createdAt",
            "explanation.objects[1].usedAt[0]",
            "explanation.objects[1].usedAt[1]",
            "explanation.objects[1].usedAt[2]"
        ]
    );
}

#[test]
fn a_raised_at_names_an_existing_step() {
    let mut walkthrough = timeline_walkthrough();
    walkthrough["messages"]["#10"]["raisedAt"] = json!("#11");
    assert_eq!(
        paths(DocumentValidator::validate_generated(&timeline(timeline_explanation(), walkthrough))),
        vec![r##"sheets[0].walkthrough.messages["#10"].raisedAt"##]
    );
}

#[test]
fn variants_are_equally_long() {
    let mut explanation = timeline_explanation();
    explanation["chapters"][1]["variants"][2]["toMessage"] = json!(7);
    assert_eq!(paths(DocumentValidator::validate_generated(&explained(explanation))), vec!["explanation.chapters[1].variants[2]"]);
}

#[test]
fn variants_do_not_overlap() {
    let mut explanation = timeline_explanation();
    explanation["chapters"][1]["variants"][1] = json!({ "name": "Telecommands", "fromMessage": 4, "toMessage": 5 });
    assert_eq!(paths(DocumentValidator::validate_generated(&explained(explanation))), vec!["explanation.chapters[1].variants[1]"]);
}

#[test]
fn variants_lie_inside_their_chapter_two_to_six_of_them() {
    let mut explanation = timeline_explanation();
    explanation["chapters"][0]["variants"] = json!([{ "name": "Only", "fromMessage": 2, "toMessage": 3 }]);
    assert_eq!(
        paths(DocumentValidator::validate_generated(&explained(explanation))),
        vec!["explanation.chapters[0].variants", "explanation.chapters[0].variants[0]"]
    );
}

#[test]
fn differences_need_variants() {
    let mut explanation = timeline_explanation();
    explanation["chapters"][1].as_object_mut().unwrap().remove("variants");
    assert_eq!(paths(DocumentValidator::validate_generated(&explained(explanation))), vec!["explanation.chapters[1].differences"]);
}

#[test]
fn a_failure_chapter_comes_after_every_story_chapter_of_its_sheet() {
    let mut explanation = timeline_explanation();
    let chapters = explanation["chapters"].as_array_mut().unwrap();
    chapters.rotate_right(1);
    assert_eq!(paths(DocumentValidator::validate_generated(&explained(explanation))), vec!["explanation.chapters[0].kind"]);
}

#[test]
fn a_term_or_alias_is_unique_ignoring_case() {
    let mut explanation = timeline_explanation();
    explanation["terms"].as_array_mut().unwrap().push(json!({ "term": "Data Platform", "definition": "Said twice." }));
    assert_eq!(paths(DocumentValidator::validate_generated(&explained(explanation))), vec!["explanation.terms[1].term"]);
}

#[test]
fn a_chapter_link_in_the_answer_names_an_existing_chapter() {
    let mut explanation = timeline_explanation();
    explanation["answer"] = json!("Read the sources [[chapter:9]].");
    assert_eq!(paths(DocumentValidator::validate_generated(&explained(explanation))), vec!["explanation.answer"]);
}

#[test]
fn a_loop_count_is_keyed_by_a_message_inside_a_loop() {
    let mut walkthrough = timeline_walkthrough();
    walkthrough["loops"]["#3"] = json!({ "passes": 1, "note": "one page" });
    assert_eq!(
        paths(DocumentValidator::validate_generated(&timeline(timeline_explanation(), walkthrough))),
        vec![r##"sheets[0].walkthrough.loops["#3"]"##]
    );
}

#[test]
fn a_linked_rule_names_one_to_six_steps() {
    let mut explanation = timeline_explanation();
    explanation["invariants"][1]["steps"] = json!(["#1", "#2", "#3", "#4", "#5", "#6", "#7"]);
    assert_eq!(paths(DocumentValidator::validate_generated(&explained(explanation))), vec!["explanation.invariants[1].steps"]);
}
