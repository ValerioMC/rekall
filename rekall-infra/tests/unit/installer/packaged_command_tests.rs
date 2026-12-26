use super::*;

/// 40% of the 8,271 words the command had before it was split by mode.
const BASE_COMMAND_WORD_LIMIT: usize = 3308;

const MODE_HEADINGS: [&str; 19] = [
    "Loading",
    "Stepping",
    "Noting",
    "Sectioning",
    "Planning",
    "Replanning",
    "Refining",
    "Discussing",
    "Rewriting",
    "Generating",
    "Explaining",
    "Reconciling",
    "Inventorying",
    "Autoconfiguring",
    "Enriching",
    "Harvesting",
    "Assessing",
    "Consolidating",
    "Wrapping up",
];

/// Packaged beside the modes and named by no row of the table: the mode files point to them.
const FILES_THE_MODES_SHARE: [&str; 2] = ["reader.md", "knowledge.md"];

fn files_named_in_the_mode_table() -> Vec<String> {
    PACKAGED_COMMAND
        .lines()
        .filter(|row| row.starts_with("| `"))
        .flat_map(|row| row.split('`').skip(1).step_by(2).map(str::to_string).collect::<Vec<_>>())
        .filter(|cell| cell.ends_with(".md"))
        .collect()
}

#[test]
fn every_file_the_mode_table_names_is_packaged() {
    let named = files_named_in_the_mode_table();
    assert_eq!(named.len() + FILES_THE_MODES_SHARE.len(), PACKAGED_MODES.len());
    for file in named.iter().map(String::as_str).chain(FILES_THE_MODES_SHARE) {
        assert!(PACKAGED_MODES.iter().any(|(name, _)| *name == file), "{file} is named in rk.md and not packaged");
    }
}

#[test]
fn every_mode_of_the_command_has_its_heading_in_a_packaged_file() {
    for heading in MODE_HEADINGS {
        let marker = format!("## {heading}\n");
        let packaged = std::iter::once(PACKAGED_COMMAND).chain(PACKAGED_MODES.iter().map(|(_, text)| *text));
        assert!(packaged.into_iter().any(|text| text.contains(&marker)), "no packaged file holds `{heading}`");
    }
}

#[test]
fn the_base_command_stays_under_its_word_limit() {
    let words = PACKAGED_COMMAND.split_whitespace().count();
    assert!(words < BASE_COMMAND_WORD_LIMIT, "rk.md has {words} words, the limit is {BASE_COMMAND_WORD_LIMIT}");
}

const KNOWLEDGE_MODE_FILES: [&str; 8] = [
    "enriching.md",
    "harvesting.md",
    "consolidating.md",
    "sectioning.md",
    "discussing.md",
    "blueprinting.md",
    "autoconfiguring.md",
    "scanning-components.md",
];

fn packaged_mode(file: &str) -> &'static str {
    PACKAGED_MODES
        .iter()
        .find(|(name, _)| *name == file)
        .map(|(_, text)| *text)
        .unwrap_or_else(|| panic!("{file} is not packaged"))
}

fn discussing_section(heading: &str) -> String {
    packaged_mode("discussing.md")
        .split("\n### ")
        .find_map(|section| section.strip_prefix(heading))
        .unwrap_or_else(|| panic!("discussing.md has no section named {heading}"))
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

#[test]
fn every_knowledge_mode_references_knowledge_contract() {
    for file in KNOWLEDGE_MODE_FILES {
        let text = packaged_mode(file);
        assert!(text.contains("knowledge.md"), "{file} must reference knowledge.md");
    }
}

#[test]
fn packaged_knowledge_contract_enforces_functional_over_implementation() {
    let text = packaged_mode("knowledge.md").to_ascii_lowercase();
    assert!(text.contains("principles"));
    assert!(text.contains("behaviour"));
    assert!(text.contains("high-level"));
    assert!(text.contains("file names"));
    assert!(text.contains("enum types"));
    assert!(!text.contains("plain words first, code names after"));
}

#[test]
fn packaged_consolidating_rewrites_implementation_heavy_pages() {
    let text = packaged_mode("consolidating.md").to_ascii_lowercase();
    assert!(text.contains("implementation-heavy"));
    assert!(text.contains("principles"));
    assert!(text.contains("behaviour"));
    assert!(text.contains("file names"));
    assert!(text.contains("enum"));
}

#[test]
fn packaged_knowledge_contract_keeps_one_concept_per_page_explained_in_plain_words() {
    let knowledge = packaged_mode("knowledge.md");
    assert!(knowledge.contains("### One concept per page"));
    assert!(knowledge.contains("in plain words"));
    assert!(knowledge.contains("`reader.md`"));
}

#[test]
fn packaged_consolidating_splits_mixed_pages_and_rewrites_the_ones_hard_to_read() {
    let consolidating = packaged_mode("consolidating.md");
    assert!(consolidating.contains("A page that mixes concepts"));
    assert!(consolidating.contains("A page that is hard to read"));
}

#[test]
fn packaged_reader_contract_opens_on_the_standard_for_every_text() {
    let reader = packaged_mode("reader.md");
    let standard = reader.find("### The standard").expect("reader.md states the standard");
    let step_texts = reader.find("### Explaining to a developer").expect("reader.md tells the two step texts apart");
    assert!(standard < step_texts);
    assert!(reader.contains("One concept per section"));
    assert!(reader.contains("Explain before you reference"));
    assert!(reader.contains("Essential only"));
}

#[test]
fn packaged_wrapup_contract_explains_one_concept_per_section_and_keeps_out_pieces_and_trivia() {
    let wrapup = packaged_mode("wrapping-up.md").to_ascii_lowercase();
    assert!(wrapup.contains("one `###` section per concept"));
    assert!(wrapup.contains("### in the knowledge base"));
    assert!(wrapup.contains("### for the next session"));
    assert!(wrapup.contains("bare filename"));
    assert!(wrapup.contains("### pieces"));
    assert!(wrapup.contains("vanity metrics"));
    assert!(wrapup.contains("durations"));
    assert!(wrapup.contains("file sizes"));
    assert!(wrapup.contains("test-pass counts"));
    assert!(!wrapup.contains("the pieces of the implementation"));
    assert!(!wrapup.contains("results of something checked or tested"));

    let reader = packaged_mode("reader.md").to_ascii_lowercase();
    assert!(!reader.contains("its table of pieces"));
    assert!(reader.contains("one section per concept"));
}

#[test]
fn packaged_discussing_answers_a_talk_heard_aloud_in_its_language_and_keeps_the_rest_below_a_line() {
    let section = discussing_section("A message from a talk\n");

    assert!(section.contains("`Aloud: Italian`, on the line under `[Talk]`, means that a voice reads your answer to me"));
    assert!(section.contains("Answer in it, whatever language the record is written in"));
    assert!(section.contains("two or three short sentences that are clear when heard once"));
    assert!(section.contains("below a line with only `---`, with an empty line before it: the voice stops there"));
    assert!(section.contains("What you save to Rekall keeps the language of the record"));
}

#[test]
fn packaged_discussing_covers_the_whole_knowledge_base_and_submits_only_after_agreement() {
    let section = discussing_section("Discussing the knowledge base\n");

    assert!(section.contains("After an explicit yes, submit everything with one `rekall_propose_knowledge` call"));
    assert!(section.contains("Propose only what we agreed"));
    assert!(section.contains("When I mention a task, read it whole before you answer"));
    assert!(section.contains("Never send `covered`"));
    assert!(section.contains("`consolidating.md`"));
    assert!(PACKAGED_COMMAND.contains("[discuss [page:<id>|change:<id>|knowledge|principle "));
}

#[test]
fn packaged_discussing_saves_a_principle_only_after_agreement_with_tools_the_command_allows() {
    let section = discussing_section("Discussing a principle\n");

    assert!(section.contains("only after an explicit yes, or when I send \"Save the agreed principle.\""));
    assert!(section.contains("Never edit code or files"));
    for tool in ["mcp__rekall__rekall_principle,", "mcp__rekall__rekall_read_principles,"] {
        assert!(PACKAGED_COMMAND.contains(tool), "{tool}");
    }
}
