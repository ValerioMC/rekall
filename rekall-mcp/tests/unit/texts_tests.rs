use super::*;

#[test]
fn every_tool_that_saves_text_for_a_person_ends_on_the_reader_contract() {
    for text in [PROPOSE_STEP, PROPOSE_FLOW, REPLAN, CREATE_TASK, NOTE, DEVIATION, DECISION, PRINCIPLE] {
        assert!(text.ends_with(reader!()), "{}", &text[..60]);
    }
}

#[test]
fn every_tool_that_writes_steps_tells_the_guide_for_the_developer_from_the_detail_for_the_session() {
    for text in [PROPOSE_STEP, PROPOSE_FLOW, REPLAN, CREATE_TASK, EDIT_STEP] {
        assert!(text.contains("`guide`") || text.contains("\"guide\""), "{}", &text[..60]);
    }
    assert!(reader!().contains("`<developer>`"));
}

#[test]
fn the_reader_contract_asks_for_the_idea_first_each_fact_once_and_a_short_guide() {
    let contract = reader!();
    assert!(contract.contains("Say the idea first"));
    assert!(contract.contains("Say each fact once"));
    assert!(contract.contains("about 150 words, 250 for a step across layers"));
}

#[test]
fn the_reader_contract_keeps_one_concept_per_section_and_explains_before_it_references() {
    let contract = reader!();
    assert!(contract.contains("one concept per section"));
    assert!(contract.contains("Explain before you reference"));
    assert!(contract.contains("only what is essential"));
}

#[test]
fn the_reader_contract_names_the_two_lead_ins_the_console_reads() {
    let contract = reader!();
    assert!(contract.contains("`**The idea.**`"));
    assert!(contract.contains("`**What to check.**`"));
}

#[test]
fn every_knowledge_writing_tool_ends_on_the_knowledge_contract() {
    for text in [PROPOSE_KNOWLEDGE, PROJECT_SECTION, PROPOSE_PAGE_DISCUSSION] {
        assert!(text.ends_with(knowledge!()), "{}", &text[..60]);
    }
}

#[test]
fn the_knowledge_contract_keeps_one_concept_per_page_explained_in_plain_words() {
    let contract = knowledge!();
    assert!(contract.contains("one concept per page"));
    assert!(contract.contains("in plain words"));
}

#[test]
fn knowledge_and_component_prompts_enforce_functional_over_implementation_detail() {
    let contract = knowledge!().to_ascii_lowercase();
    assert!(contract.contains("principles"));
    assert!(contract.contains("behaviour"));
    assert!(contract.contains("file names"));
    assert!(contract.contains("enum types"));
    assert!(contract.contains("`<developer>`"));

    let read = READ_KNOWLEDGE.to_ascii_lowercase();
    assert!(read.contains("distill"));
    assert!(read.contains("never transcribe"));

    let component = COMPONENT.to_ascii_lowercase();
    assert!(!component.contains("of the folders and files that matter"));
    assert!(!component.contains("the files a change touches"));
    assert!(!component.contains("and a path says where"));
    assert!(!component.contains("public functions"));
    assert!(component.contains("each fact is one you read in the folder"));
    assert!(component.contains("never invent a command, a variable or a route"));

    assert!(CONTEXT.contains("knowledge pages"));
}

#[test]
fn wrapup_prompt_explains_one_concept_per_section_and_keeps_out_pieces_and_trivia() {
    let wrapup = WRAPUP.to_ascii_lowercase();
    assert!(wrapup.contains("one `###` section per concept"));
    assert!(wrapup.contains("`<developer>`"));
    assert!(wrapup.contains("### in the knowledge base"));
    assert!(wrapup.contains("### for the next session"));
    assert!(wrapup.contains("bare filename"));
    assert!(wrapup.contains("### pieces"));
    assert!(wrapup.contains("vanity metrics"));
    assert!(wrapup.contains("durations"));
    assert!(wrapup.contains("file sizes"));
    assert!(wrapup.contains("test-pass counts"));
    assert!(!wrapup.contains("several pieces of implementation are a table"));
    assert!(!wrapup.contains("results of something checked or tested are a table"));
    assert!(wrapup.contains("write the state, never the story of getting there"));
    assert!(wrapup.contains("auto-commit"));
}

#[test]
fn a_rule_that_holds_in_any_language_is_sent_to_general() {
    assert!(PRINCIPLE.contains("it holds in any language: `General`"));
    assert!(READ_PRINCIPLES.contains("then General, then every language"));
}
