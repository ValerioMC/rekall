use super::*;

#[test]
fn every_tool_that_saves_text_for_a_person_ends_on_the_reader_contract() {
    for text in [PROPOSE_STEP, PROPOSE_FLOW, REPLAN, CREATE_TASK, NOTE, DEVIATION, DECISION] {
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
