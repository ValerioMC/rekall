use serde_json::json;

use super::*;
use crate::document::Invariant;

#[test]
fn reading_trims_titles_keys_and_the_blank_lines_around_the_mermaid() {
    let document = DocumentCodec::from_value(json!({
        "sheets": [{
            "title": "  ",
            "mermaid": "\n\nsequenceDiagram\n  A->>B: hi\n\n",
            "links": { " A ": [{ "file": "src/a.rs" }] }
        }]
    }))
    .unwrap();
    let sheet = &document.sheets[0];
    assert_eq!(sheet.title, None);
    assert_eq!(sheet.mermaid, "sequenceDiagram\n  A->>B: hi");
    assert!(sheet.links.contains_key("A"));
}

#[test]
fn a_field_the_format_does_not_define_is_refused() {
    let refused = DocumentCodec::from_value(json!({ "sheets": [{ "mermaid": "pie", "kind": "pie" }] }));
    assert!(refused.unwrap_err().to_string().contains("unknown field `kind`"));
}

#[test]
fn what_is_written_reads_back_the_same() {
    let document = DocumentCodec::from_value(json!({
        "sheets": [{ "mermaid": "flowchart LR\n A-->B", "links": { "A": [{ "file": "a.rs", "startLine": 2, "endLine": 9, "symbol": "a" }] } }]
    }))
    .unwrap();
    assert_eq!(DocumentCodec::parse(&DocumentCodec::write(&document)).unwrap(), document);
}

#[test]
fn reading_trims_a_walkthrough_and_drops_its_blank_texts() {
    let document = DocumentCodec::from_value(json!({
        "sheets": [{
            "mermaid": "sequenceDiagram\n  A->>B: hi",
            "walkthrough": { "external": [" B "], "messages": { " #1 ": { "explain": "  ", "input": " id " } } }
        }]
    }))
    .unwrap();
    let walkthrough = document.sheets[0].walkthrough.as_ref().unwrap();
    assert_eq!(walkthrough.external, vec!["B"]);
    let message = &walkthrough.messages["#1"];
    assert_eq!((message.explain.as_deref(), message.input.as_deref()), (None, Some("id")));
    assert_eq!(DocumentCodec::parse(&DocumentCodec::write(&document)).unwrap(), document);
}

#[test]
fn a_scenario_is_trimmed_and_reads_back_the_same() {
    let document = DocumentCodec::from_value(json!({
        "scenario": { "situation": " You drag step 4 above step 2 ", "example": "RK-12, step 4", "outcome": "steps 1, 4, 2, 3" },
        "sheets": [{ "mermaid": "sequenceDiagram\n  A->>B: hi" }]
    }))
    .unwrap();
    assert_eq!(document.scenario.as_ref().unwrap().situation, "You drag step 4 above step 2");
    assert_eq!(DocumentCodec::parse(&DocumentCodec::write(&document)).unwrap(), document);
}

#[test]
fn a_document_stored_without_a_scenario_still_reads() {
    let document = DocumentCodec::parse(r#"{"sheets":[{"mermaid":"flowchart LR\n A-->B"}]}"#).unwrap();
    assert_eq!(document.scenario, None);
    assert!(!DocumentCodec::write(&document).contains("scenario"));
}

#[test]
fn an_explanation_is_trimmed_and_reads_back_the_same() {
    let document = DocumentCodec::from_value(json!({
        "explanation": {
            "answer": " Bound once, brokered per terminal. ",
            "invariants": [" No column holds a raw credential. "],
            "chapters": [{ "title": " Bind ", "summary": " Binds it. ", "fromMessage": 1, "toMessage": 1 }]
        },
        "sheets": [{ "mermaid": "sequenceDiagram\n  A->>B: hi" }]
    }))
    .unwrap();
    let explanation = document.explanation.as_ref().unwrap();
    assert_eq!(explanation.answer, "Bound once, brokered per terminal.");
    assert_eq!(explanation.invariants, vec![Invariant::Text("No column holds a raw credential.".into())]);
    assert_eq!((explanation.chapters[0].title.as_str(), explanation.chapters[0].summary.as_str()), ("Bind", "Binds it."));
    assert_eq!(explanation.chapters[0].sheet, 0);
    assert_eq!(DocumentCodec::parse(&DocumentCodec::write(&document)).unwrap(), document);
}

#[test]
fn a_document_stored_without_an_explanation_still_reads() {
    let document = DocumentCodec::parse(r#"{"sheets":[{"mermaid":"sequenceDiagram\n A->>B: hi"}]}"#).unwrap();
    assert_eq!(document.explanation, None);
    assert!(!DocumentCodec::write(&document).contains("explanation"));
}

#[test]
fn a_chapter_field_the_format_does_not_define_is_refused() {
    let refused = DocumentCodec::from_value(json!({
        "explanation": { "answer": "a", "chapters": [{ "title": "t", "summary": "s", "fromMessage": 1, "toMessage": 1, "beats": 3 }] },
        "sheets": [{ "mermaid": "pie" }]
    }));
    assert!(refused.unwrap_err().to_string().contains("unknown field `beats`"));
}

#[test]
fn both_invariant_shapes_read_back_the_same() {
    let document = DocumentCodec::from_value(json!({
        "explanation": {
            "answer": "a",
            "invariants": [" Plain rule. ", { "text": " Linked rule. ", "steps": [" #2 "] }]
        },
        "sheets": [{ "mermaid": "sequenceDiagram\n  A->>B: hi\n  B->>A: ho" }]
    }))
    .unwrap();
    let invariants = &document.explanation.as_ref().unwrap().invariants;
    assert_eq!(
        invariants,
        &vec![Invariant::Text("Plain rule.".into()), Invariant::Linked { text: "Linked rule.".into(), steps: vec!["#2".into()] }]
    );
    assert_eq!(DocumentCodec::parse(&DocumentCodec::write(&document)).unwrap(), document);
}

#[test]
fn a_document_without_the_new_fields_is_written_back_unchanged() {
    let stored = r##"{"explanation":{"answer":"a","invariants":["holds"],"chapters":[{"title":"t","summary":"s","sheet":0,"fromMessage":1,"toMessage":1}]},"sheets":[{"mermaid":"sequenceDiagram\n  A->>B: hi","walkthrough":{"messages":{"#1":{"explain":"e"}}}}]}"##;
    assert_eq!(DocumentCodec::write(&DocumentCodec::parse(stored).unwrap()), stored);
}

#[test]
fn the_new_fields_read_back_the_same() {
    let document = DocumentCodec::from_value(json!({
        "explanation": {
            "answer": "a",
            "provenance": " SA-53 · SA-57 · SA-59 ",
            "chapters": [{
                "title": "Read each source", "summary": "s", "fromMessage": 1, "toMessage": 2, "kind": "failure",
                "variants": [{ "name": " Überlog ", "fromMessage": 1, "toMessage": 1 }, { "name": "Telecommands", "fromMessage": 2, "toMessage": 2 }],
                "differences": [{ "topic": "Paging", "text": "keyset vs OFFSET", "steps": ["#1"] }]
            }],
            "terms": [{ "term": "DFP", "aliases": [" ", "data platform"], "definition": "d" }],
            "objects": [{ "name": "Period", "what": "w", "example": " ", "createdAt": "#1", "usedAt": ["#2"] }]
        },
        "sheets": [{
            "mermaid": "sequenceDiagram\n  loop pages\n    A->>B: hi\n  end\n  B->>A: ho",
            "walkthrough": { "messages": { "#2": { "raisedAt": " #1 " } }, "loops": { " #1 ": { "passes": 3, "note": " three pages " } } }
        }]
    }))
    .unwrap();
    let explanation = document.explanation.as_ref().unwrap();
    assert_eq!(explanation.provenance.as_deref(), Some("SA-53 · SA-57 · SA-59"));
    assert_eq!(explanation.terms[0].aliases, vec!["data platform"]);
    assert_eq!(explanation.objects[0].example, None);
    assert_eq!(explanation.chapters[0].variants[0].name, "Überlog");
    let walkthrough = document.sheets[0].walkthrough.as_ref().unwrap();
    assert_eq!(walkthrough.messages["#2"].raised_at.as_deref(), Some("#1"));
    assert_eq!(walkthrough.loops["#1"].note, "three pages");
    assert_eq!(DocumentCodec::parse(&DocumentCodec::write(&document)).unwrap(), document);
}

#[test]
fn a_linked_invariant_field_the_format_does_not_define_is_refused() {
    let refused = DocumentCodec::from_value(json!({
        "explanation": { "answer": "a", "invariants": [{ "text": "t", "steps": ["#1"], "weight": 2 }] },
        "sheets": [{ "mermaid": "pie" }]
    }));
    assert!(refused.is_err());
}
