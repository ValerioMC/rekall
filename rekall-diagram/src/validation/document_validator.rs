use std::collections::{BTreeMap, HashMap};

use crate::document::{
    ChapterKind, ChapterVariant, DiagramDocument, DiagramExplanation, DiagramKind, DiagramSheet, Difference, Invariant, LoopCount,
    Scenario, SourceLocation, StepReference, Term, Walkthrough, WalkthroughChapter, WalkthroughMessage, WalkthroughObject,
};
use crate::mermaid::{ElementKey, MermaidText};

use super::{DocumentViolation, DocumentViolations};

pub const MAX_SHEETS: usize = 8;
const MAX_TITLE_CHARACTERS: usize = 120;
const MAX_MERMAID_CHARACTERS: usize = 100_000;
const MAX_LINKS_PER_SHEET: usize = 400;
const MAX_SOURCES_PER_LINK: usize = 8;
const MAX_EXPLAIN_CHARACTERS: usize = 1_000;
const MAX_VALUE_CHARACTERS: usize = 2_000;
const MAX_SCENARIO_FIELD_CHARACTERS: usize = 1_000;
const MAX_ANSWER_CHARACTERS: usize = 4_000;
const MAX_INVARIANTS: usize = 8;
const MAX_INVARIANT_CHARACTERS: usize = 400;
const MAX_CHAPTERS: usize = 12;
const MAX_CHAPTER_TITLE_CHARACTERS: usize = 160;
const MAX_CHAPTER_SUMMARY_CHARACTERS: usize = 1_000;
const MAX_PROVENANCE_CHARACTERS: usize = 300;
const MAX_INVARIANT_STEPS: usize = 6;
const MAX_TERMS: usize = 40;
const MAX_TERM_CHARACTERS: usize = 60;
const MAX_DEFINITION_CHARACTERS: usize = 300;
const MAX_OBJECTS: usize = 20;
const MAX_OBJECT_NAME_CHARACTERS: usize = 80;
const MAX_OBJECT_WHAT_CHARACTERS: usize = 300;
const MAX_OBJECT_EXAMPLE_CHARACTERS: usize = 400;
const MAX_RUNTIME_CHARACTERS: usize = 60;
const MAX_USED_AT: usize = 12;
const MIN_VARIANTS: usize = 2;
const MAX_VARIANTS: usize = 6;
const MAX_VARIANT_NAME_CHARACTERS: usize = 60;
const MAX_DIFFERENCES: usize = 8;
const MAX_TOPIC_CHARACTERS: usize = 60;
const MAX_DIFFERENCE_CHARACTERS: usize = 400;
const MAX_DIFFERENCE_STEPS: usize = 6;
const MAX_LOOP_NOTE_CHARACTERS: usize = 300;
const CHAPTER_MARKER: &str = "[[chapter:";

/// Checks a parsed document against what the console relies on: every sheet declares a Mermaid
/// type, every link names something its sheet draws and a sane span of code, and a walkthrough
/// speaks of messages its sequence sends and opens only other sequence sheets. A scenario, when
/// there is one, fills its three fields; an explanation answers and its chapters cover messages a
/// sequence sheet sends.
pub struct DocumentValidator {
    violations: Vec<DocumentViolation>,
}

impl DocumentValidator {
    pub fn validate(document: &DiagramDocument) -> Result<(), DocumentViolations> {
        let mut validator = Self { violations: Vec::new() };
        validator.check(document);
        DocumentViolations::into_result(validator.violations)
    }

    /// The rules of `validate`, a scenario, and on a walkthrough an explanation with chapters: what a
    /// session writes answers the developer before it draws.
    pub fn validate_generated(document: &DiagramDocument) -> Result<(), DocumentViolations> {
        let mut validator = Self { violations: Vec::new() };
        if document.scenario.is_none() {
            validator.refuse(
                "scenario",
                "a diagram opens on its scenario: `situation` (who does what, where), `example` (the concrete values) \
                 and `outcome` (what they see or get at the end)",
            );
        }
        if document.has_walkthrough() {
            validator.require_explanation(document.explanation.as_ref());
        }
        validator.check(document);
        DocumentViolations::into_result(validator.violations)
    }

    fn check(&mut self, document: &DiagramDocument) {
        if let Some(scenario) = &document.scenario {
            self.check_scenario(scenario);
        }
        if document.sheets.is_empty() {
            self.refuse("sheets", "a diagram needs at least one sheet");
        }
        if document.sheets.len() > MAX_SHEETS {
            self.refuse("sheets", &format!("at most {MAX_SHEETS} sheets, found {}", document.sheets.len()));
        }
        if let Some(explanation) = &document.explanation {
            self.check_explanation(explanation, &document.sheets);
        }
        for (index, sheet) in document.sheets.iter().enumerate() {
            let at = format!("sheets[{index}]");
            self.check_sheet(&at, sheet);
            if let Some(walkthrough) = &sheet.walkthrough {
                self.check_walkthrough(&format!("{at}.walkthrough"), index, walkthrough, &document.sheets);
            }
        }
    }

    fn check_scenario(&mut self, scenario: &Scenario) {
        for (field, text) in scenario.fields() {
            self.check_text(&format!("scenario.{field}"), text, MAX_SCENARIO_FIELD_CHARACTERS);
        }
    }

    fn require_explanation(&mut self, explanation: Option<&DiagramExplanation>) {
        match explanation {
            None => self.refuse(
                "explanation",
                "a walkthrough answers the question before it draws: `answer` (what the mechanism does and why it is \
                 split that way), `invariants` (the rules that hold across it) and `chapters` (the stages its messages \
                 are read in)",
            ),
            Some(explanation) if explanation.chapters.is_empty() => self.refuse(
                "explanation.chapters",
                "group the walkthrough's messages into at least one chapter: `title`, `summary`, `sheet`, \
                 `fromMessage` and `toMessage`",
            ),
            Some(_) => {}
        }
    }

    fn check_explanation(&mut self, explanation: &DiagramExplanation, sheets: &[DiagramSheet]) {
        self.check_text("explanation.answer", &explanation.answer, MAX_ANSWER_CHARACTERS);
        self.check_chapter_markers(&explanation.answer, explanation.chapters.len());
        if let Some(provenance) = &explanation.provenance {
            self.check_text("explanation.provenance", provenance, MAX_PROVENANCE_CHARACTERS);
        }
        if explanation.invariants.len() > MAX_INVARIANTS {
            self.refuse("explanation.invariants", &format!("at most {MAX_INVARIANTS} invariants, found {}", explanation.invariants.len()));
        }
        for (index, invariant) in explanation.invariants.iter().enumerate() {
            self.check_invariant(&format!("explanation.invariants[{index}]"), invariant, sheets);
        }
        if explanation.chapters.len() > MAX_CHAPTERS {
            self.refuse("explanation.chapters", &format!("at most {MAX_CHAPTERS} chapters, found {}", explanation.chapters.len()));
        }
        for (index, chapter) in explanation.chapters.iter().enumerate() {
            self.check_chapter(&format!("explanation.chapters[{index}]"), chapter, sheets);
        }
        self.check_failure_order(&explanation.chapters);
        self.check_terms(&explanation.terms);
        self.check_objects(&explanation.objects, sheets);
    }

    /// Every `[[chapter:N]]` in the answer names one of its chapters, counted from 1.
    fn check_chapter_markers(&mut self, answer: &str, chapters: usize) {
        for marker in answer.split(CHAPTER_MARKER).skip(1) {
            let Some((number, _)) = marker.split_once("]]") else {
                return self.refuse("explanation.answer", "a chapter link is not closed: write `[[chapter:N]]`");
            };
            match number.parse::<usize>() {
                Ok(chapter) if (1..=chapters).contains(&chapter) => {}
                Ok(_) => self.refuse(
                    "explanation.answer",
                    &format!("[[chapter:{number}]] names no chapter: the explanation has {chapters}, counted from 1"),
                ),
                Err(_) => self.refuse(
                    "explanation.answer",
                    &format!("[[chapter:{number}]] is not a chapter link: write `[[chapter:N]]` with N counted from 1"),
                ),
            }
        }
    }

    fn check_invariant(&mut self, at: &str, invariant: &Invariant, sheets: &[DiagramSheet]) {
        let Invariant::Linked { text, steps } = invariant else {
            return self.check_text(at, invariant.text(), MAX_INVARIANT_CHARACTERS);
        };
        self.check_text(&format!("{at}.text"), text, MAX_INVARIANT_CHARACTERS);
        if steps.is_empty() || steps.len() > MAX_INVARIANT_STEPS {
            self.refuse(
                &format!("{at}.steps"),
                &format!("a rule names 1 to {MAX_INVARIANT_STEPS} steps that enforce it, found {}; without any, write it as plain text", steps.len()),
            );
        }
        self.check_step_references(&format!("{at}.steps"), steps, sheets);
    }

    fn check_chapter(&mut self, at: &str, chapter: &WalkthroughChapter, sheets: &[DiagramSheet]) {
        self.check_text(&format!("{at}.title"), &chapter.title, MAX_CHAPTER_TITLE_CHARACTERS);
        self.check_text(&format!("{at}.summary"), &chapter.summary, MAX_CHAPTER_SUMMARY_CHARACTERS);
        self.check_differences(at, chapter, sheets);
        let consequence = "its messages cannot be grouped into a chapter";
        let Some(sent) = self.sequence_messages(&format!("{at}.sheet"), chapter.sheet, sheets, consequence) else { return };
        if chapter.from_message == 0 {
            self.refuse(&format!("{at}.fromMessage"), "messages are counted from 1");
        }
        if chapter.to_message < chapter.from_message {
            self.refuse(&format!("{at}.toMessage"), "ends before it starts");
        }
        if chapter.to_message > sent {
            self.refuse(&format!("{at}.toMessage"), &format!("there is no message #{}: the sequence sends {sent}", chapter.to_message));
        }
        self.check_variants(at, chapter);
    }

    /// Variants tell one pattern across ranges of the chapter: 2 to 6 of them, inside it, apart and
    /// equally long, so the k-th message of each is the same step.
    fn check_variants(&mut self, at: &str, chapter: &WalkthroughChapter) {
        if chapter.variants.is_empty() {
            return;
        }
        let path = format!("{at}.variants");
        let count = chapter.variants.len();
        if !(MIN_VARIANTS..=MAX_VARIANTS).contains(&count) {
            self.refuse(&path, &format!("a chapter folds {MIN_VARIANTS} to {MAX_VARIANTS} variants, found {count}"));
        }
        for (index, variant) in chapter.variants.iter().enumerate() {
            self.check_variant(&format!("{path}[{index}]"), variant, chapter);
        }
        self.check_variant_lengths(&path, &chapter.variants);
        self.check_variant_overlaps(&path, &chapter.variants);
    }

    fn check_variant(&mut self, at: &str, variant: &ChapterVariant, chapter: &WalkthroughChapter) {
        self.check_text(&format!("{at}.name"), &variant.name, MAX_VARIANT_NAME_CHARACTERS);
        if variant.to_message < variant.from_message {
            return self.refuse(&format!("{at}.toMessage"), "ends before it starts");
        }
        if variant.from_message < chapter.from_message || variant.to_message > chapter.to_message {
            self.refuse(
                at,
                &format!(
                    "messages #{}..#{} lie outside the chapter's #{}..#{}",
                    variant.from_message, variant.to_message, chapter.from_message, chapter.to_message
                ),
            );
        }
    }

    fn check_variant_lengths(&mut self, path: &str, variants: &[ChapterVariant]) {
        let expected = variants[0].message_count();
        for (index, variant) in variants.iter().enumerate().skip(1) {
            if variant.message_count() != expected {
                self.refuse(
                    &format!("{path}[{index}]"),
                    &format!(
                        "covers {} messages and variants[0] covers {expected}: variants are one pattern, so they are equally long",
                        variant.message_count()
                    ),
                );
            }
        }
    }

    fn check_variant_overlaps(&mut self, path: &str, variants: &[ChapterVariant]) {
        for (index, variant) in variants.iter().enumerate() {
            if let Some(earlier) = variants[..index].iter().position(|earlier| earlier.overlaps(variant)) {
                self.refuse(&format!("{path}[{index}]"), &format!("overlaps variants[{earlier}]: each message belongs to one variant"));
            }
        }
    }

    fn check_differences(&mut self, at: &str, chapter: &WalkthroughChapter, sheets: &[DiagramSheet]) {
        if chapter.differences.is_empty() {
            return;
        }
        let path = format!("{at}.differences");
        if chapter.variants.is_empty() {
            return self.refuse(&path, "differences set variants apart, so a chapter without `variants` has none");
        }
        if chapter.differences.len() > MAX_DIFFERENCES {
            self.refuse(&path, &format!("at most {MAX_DIFFERENCES} differences, found {}", chapter.differences.len()));
        }
        for (index, difference) in chapter.differences.iter().enumerate() {
            self.check_difference(&format!("{path}[{index}]"), difference, sheets);
        }
    }

    fn check_difference(&mut self, at: &str, difference: &Difference, sheets: &[DiagramSheet]) {
        self.check_text(&format!("{at}.topic"), &difference.topic, MAX_TOPIC_CHARACTERS);
        self.check_text(&format!("{at}.text"), &difference.text, MAX_DIFFERENCE_CHARACTERS);
        if difference.steps.len() > MAX_DIFFERENCE_STEPS {
            self.refuse(&format!("{at}.steps"), &format!("at most {MAX_DIFFERENCE_STEPS} steps, found {}", difference.steps.len()));
        }
        self.check_step_references(&format!("{at}.steps"), &difference.steps, sheets);
    }

    /// What goes wrong is read after the success path: a failure chapter comes after every story
    /// chapter of its sheet.
    fn check_failure_order(&mut self, chapters: &[WalkthroughChapter]) {
        for (index, chapter) in chapters.iter().enumerate() {
            if chapter.kind != ChapterKind::Failure {
                continue;
            }
            let later_story = chapters[index + 1..]
                .iter()
                .position(|later| later.kind == ChapterKind::Story && later.sheet == chapter.sheet)
                .map(|offset| index + 1 + offset);
            if let Some(later) = later_story {
                self.refuse(
                    &format!("explanation.chapters[{index}].kind"),
                    &format!(
                        "a failure chapter comes after every story chapter of sheet {}, but chapters[{later}] tells the story after it",
                        chapter.sheet
                    ),
                );
            }
        }
    }

    fn check_terms(&mut self, terms: &[Term]) {
        if terms.len() > MAX_TERMS {
            self.refuse("explanation.terms", &format!("at most {MAX_TERMS} terms, found {}", terms.len()));
        }
        for (index, term) in terms.iter().enumerate() {
            let at = format!("explanation.terms[{index}]");
            self.check_text(&format!("{at}.term"), &term.term, MAX_TERM_CHARACTERS);
            for (position, alias) in term.aliases.iter().enumerate() {
                self.check_length(&format!("{at}.aliases[{position}]"), alias, MAX_TERM_CHARACTERS);
            }
            self.check_text(&format!("{at}.definition"), &term.definition, MAX_DEFINITION_CHARACTERS);
        }
        self.check_terms_unique(terms);
    }

    /// A word, ignoring case, is the term or an alias of one term only, so a hover has one meaning.
    fn check_terms_unique(&mut self, terms: &[Term]) {
        let mut named_by: HashMap<String, usize> = HashMap::new();
        for (index, term) in terms.iter().enumerate() {
            let aliases = term.aliases.iter().enumerate().map(|(position, alias)| (format!("aliases[{position}]"), alias));
            for (field, name) in std::iter::once(("term".to_string(), &term.term)).chain(aliases) {
                let Some(earlier) = named_by.insert(name.to_lowercase(), index) else { continue };
                self.refuse(
                    &format!("explanation.terms[{index}].{field}"),
                    &format!("\"{name}\" is already named by terms[{earlier}]: terms and aliases are unique, ignoring case"),
                );
            }
        }
    }

    fn check_objects(&mut self, objects: &[WalkthroughObject], sheets: &[DiagramSheet]) {
        if objects.len() > MAX_OBJECTS {
            self.refuse("explanation.objects", &format!("at most {MAX_OBJECTS} objects, found {}", objects.len()));
        }
        for (index, object) in objects.iter().enumerate() {
            self.check_object(&format!("explanation.objects[{index}]"), object, sheets);
        }
    }

    fn check_object(&mut self, at: &str, object: &WalkthroughObject, sheets: &[DiagramSheet]) {
        self.check_text(&format!("{at}.name"), &object.name, MAX_OBJECT_NAME_CHARACTERS);
        self.check_text(&format!("{at}.what"), &object.what, MAX_OBJECT_WHAT_CHARACTERS);
        if let Some(example) = &object.example {
            self.check_length(&format!("{at}.example"), example, MAX_OBJECT_EXAMPLE_CHARACTERS);
        }
        if let Some(runtime) = &object.runtime {
            self.check_length(&format!("{at}.runtime"), runtime, MAX_RUNTIME_CHARACTERS);
        }
        if let Some(created_at) = &object.created_at {
            self.check_step_reference(&format!("{at}.createdAt"), created_at, sheets);
        }
        if object.used_at.len() > MAX_USED_AT {
            self.refuse(&format!("{at}.usedAt"), &format!("at most {MAX_USED_AT} steps, found {}", object.used_at.len()));
        }
        self.check_step_references(&format!("{at}.usedAt"), &object.used_at, sheets);
    }

    fn check_step_references(&mut self, path: &str, references: &[String], sheets: &[DiagramSheet]) {
        for (index, reference) in references.iter().enumerate() {
            self.check_step_reference(&format!("{path}[{index}]"), reference, sheets);
        }
    }

    /// A step reference names a message that a sequence sheet of this diagram sends.
    fn check_step_reference(&mut self, path: &str, reference: &str, sheets: &[DiagramSheet]) {
        let step = match StepReference::parse(reference) {
            Ok(step) => step,
            Err(reason) => return self.refuse(path, &reason),
        };
        let Some(sent) = self.sequence_messages(path, step.sheet, sheets, "it has no steps") else { return };
        if step.message > sent {
            self.refuse(path, &format!("there is no step {reference}: sheet {} sends {sent} messages", step.sheet));
        }
    }

    /// How many messages the sheet at `target` sends; none, with the refusal, when it is not a
    /// sequence. `consequence` ends that refusal.
    fn sequence_messages(&mut self, path: &str, target: usize, sheets: &[DiagramSheet], consequence: &str) -> Option<u32> {
        let Some(sheet) = sheets.get(target) else {
            self.refuse(path, &format!("there is no sheet {target}: sheets are counted from 0 and the diagram has {}", sheets.len()));
            return None;
        };
        if sheet.kind() != Some(DiagramKind::Sequence) {
            self.refuse(path, &format!("sheet {target} is not a sequence, so {consequence}"));
            return None;
        }
        Some(MermaidText::new(&sheet.mermaid).message_count())
    }

    fn check_sheet(&mut self, at: &str, sheet: &DiagramSheet) {
        if let Some(title) = &sheet.title {
            self.check_length(&format!("{at}.title"), title, MAX_TITLE_CHARACTERS);
        }
        let Some(kind) = self.check_mermaid(&format!("{at}.mermaid"), &sheet.mermaid) else { return };
        if sheet.links.is_empty() {
            return;
        }
        if !kind.links_elements() {
            return self.refuse(
                &format!("{at}.links"),
                &format!("a {kind} sheet is drawn by Mermaid itself, so its elements cannot open code; leave `links` out"),
            );
        }
        if sheet.links.len() > MAX_LINKS_PER_SHEET {
            self.refuse(&format!("{at}.links"), &format!("at most {MAX_LINKS_PER_SHEET} links, found {}", sheet.links.len()));
        }
        let text = MermaidText::new(&sheet.mermaid);
        for (key, sources) in &sheet.links {
            let path = format!("{at}.links[{key:?}]");
            self.check_target(&path, kind, &text, key);
            self.check_sources(&path, sources);
        }
    }

    /// The Mermaid has to be there and declare a type; that type is what the rest is held to.
    fn check_mermaid(&mut self, path: &str, mermaid: &str) -> Option<DiagramKind> {
        if mermaid.trim().is_empty() {
            self.refuse(path, "must not be blank");
            return None;
        }
        self.check_length(path, mermaid, MAX_MERMAID_CHARACTERS);
        let kind = MermaidText::new(mermaid).declared_kind();
        if kind.is_none() {
            self.refuse(
                path,
                "the first line has to declare a Mermaid diagram type, such as `sequenceDiagram`, `flowchart LR`, \
                 `stateDiagram-v2`, `classDiagram` or `erDiagram`",
            );
        }
        kind
    }

    fn check_target(&mut self, path: &str, kind: DiagramKind, text: &MermaidText, key: &str) {
        if key.is_empty() {
            return self.refuse(path, "the key must not be blank");
        }
        match ElementKey::parse(key) {
            Err(reason) => self.refuse(path, &reason),
            Ok(ElementKey::Message(_)) if kind != DiagramKind::Sequence => {
                self.refuse(path, "message numbers (`#n`) only address the messages of a sequence")
            }
            Ok(ElementKey::Message(number)) => self.check_message_number(path, text, number),
            Ok(ElementKey::Element(id)) => {
                if !text.mentions(id) {
                    self.refuse(path, &format!("the Mermaid draws nothing with the id \"{id}\""));
                }
            }
        }
    }

    fn check_message_number(&mut self, path: &str, text: &MermaidText, number: u32) {
        let sent = text.message_count();
        if number > sent {
            self.refuse(path, &format!("there is no message #{number}: the sequence sends {sent}"));
        }
    }

    /// `index` is the walkthrough's own sheet in `sheets`, the list `opens` and step references point into.
    fn check_walkthrough(&mut self, at: &str, index: usize, walkthrough: &Walkthrough, sheets: &[DiagramSheet]) {
        let sheet = &sheets[index];
        match sheet.kind() {
            None => return,
            Some(DiagramKind::Sequence) => {}
            Some(kind) => return self.refuse(at, &format!("only a sequence plays as a walkthrough; this sheet is a {kind}")),
        }
        let text = MermaidText::new(&sheet.mermaid);
        for (position, id) in walkthrough.external.iter().enumerate() {
            if !text.mentions(id) {
                self.refuse(&format!("{at}.external[{position}]"), &format!("the sequence has no participant \"{id}\""));
            }
        }
        if walkthrough.messages.len() > MAX_LINKS_PER_SHEET {
            self.refuse(&format!("{at}.messages"), &format!("at most {MAX_LINKS_PER_SHEET} messages, found {}", walkthrough.messages.len()));
        }
        for (key, message) in &walkthrough.messages {
            let path = format!("{at}.messages[{key:?}]");
            match ElementKey::parse(key) {
                Ok(ElementKey::Message(number)) => self.check_message_number(&path, &text, number),
                Ok(ElementKey::Element(_)) => self.refuse(&path, "a walkthrough addresses messages by number, like `#3`"),
                Err(reason) => self.refuse(&path, &reason),
            }
            self.check_walkthrough_message(&path, index, message, sheets);
        }
        self.check_loops(at, &text, &walkthrough.loops);
    }

    fn check_loops(&mut self, at: &str, text: &MermaidText, loops: &BTreeMap<String, LoopCount>) {
        for (key, count) in loops {
            let path = format!("{at}.loops[{key:?}]");
            self.check_loop_key(&path, text, key);
            if count.passes == 0 {
                self.refuse(&format!("{path}.passes"), "a loop the scenario reaches runs at least once");
            }
            self.check_text(&format!("{path}.note"), &count.note, MAX_LOOP_NOTE_CHARACTERS);
        }
    }

    fn check_loop_key(&mut self, path: &str, text: &MermaidText, key: &str) {
        let number = match ElementKey::parse(key) {
            Ok(ElementKey::Message(number)) => number,
            Ok(ElementKey::Element(_)) => return self.refuse(path, "a loop is keyed by a message inside it, like `#18`"),
            Err(reason) => return self.refuse(path, &reason),
        };
        let sent = text.message_count();
        if number > sent {
            return self.refuse(path, &format!("there is no message #{number}: the sequence sends {sent}"));
        }
        if !text.message_in_loop(number) {
            self.refuse(path, &format!("message #{number} is not inside a `loop` … `end` block, so it has no passes to count"));
        }
    }

    fn check_walkthrough_message(&mut self, at: &str, index: usize, message: &WalkthroughMessage, sheets: &[DiagramSheet]) {
        if message.is_empty() {
            return self.refuse(at, "give it an `explain`, `input`, `output`, `opens` or `raisedAt`, or leave the message out");
        }
        if let Some(raised_at) = &message.raised_at {
            self.check_step_reference(&format!("{at}.raisedAt"), raised_at, sheets);
        }
        if let Some(explain) = &message.explain {
            self.check_length(&format!("{at}.explain"), explain, MAX_EXPLAIN_CHARACTERS);
        }
        for (field, value) in [("input", &message.input), ("output", &message.output)] {
            if let Some(value) = value {
                self.check_length(&format!("{at}.{field}"), value, MAX_VALUE_CHARACTERS);
            }
        }
        let Some(target) = message.opens else { return };
        let path = format!("{at}.opens");
        match sheets.get(target).map(DiagramSheet::kind) {
            _ if target == index => self.refuse(&path, "a sheet cannot open itself"),
            None => self.refuse(&path, &format!("there is no sheet {target}: sheets are counted from 0 and the diagram has {}", sheets.len())),
            Some(Some(DiagramKind::Sequence)) => {}
            Some(_) => self.refuse(&path, &format!("sheet {target} is not a sequence, so it cannot be walked through")),
        }
    }

    fn check_sources(&mut self, path: &str, sources: &[SourceLocation]) {
        if sources.is_empty() {
            self.refuse(path, "list at least one source, or leave the element out of `links`");
        }
        if sources.len() > MAX_SOURCES_PER_LINK {
            self.refuse(path, &format!("at most {MAX_SOURCES_PER_LINK} sources, found {}", sources.len()));
        }
        for (index, source) in sources.iter().enumerate() {
            self.check_source(&format!("{path}[{index}]"), source);
        }
    }

    fn check_source(&mut self, at: &str, source: &SourceLocation) {
        if source.file.trim().is_empty() {
            self.refuse(&format!("{at}.file"), "must not be blank");
        }
        match (source.start_line, source.end_line) {
            (Some(0), _) => self.refuse(&format!("{at}.startLine"), "lines are counted from 1"),
            (None, Some(_)) => self.refuse(&format!("{at}.endLine"), "an end line needs a start line"),
            (Some(start), Some(end)) if end < start => self.refuse(&format!("{at}.endLine"), "ends before it starts"),
            _ => {}
        }
    }

    fn check_text(&mut self, path: &str, text: &str, max: usize) {
        if text.trim().is_empty() {
            self.refuse(path, "must not be blank");
        }
        self.check_length(path, text, max);
    }

    fn check_length(&mut self, path: &str, text: &str, max: usize) {
        if text.chars().count() > max {
            self.refuse(path, &format!("at most {max} characters"));
        }
    }

    fn refuse(&mut self, path: &str, message: &str) {
        self.violations.push(DocumentViolation::new(path, message));
    }
}

#[cfg(test)]
#[path = "../../tests/unit/validation/document_validator_tests.rs"]
mod tests;
