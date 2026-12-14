use std::collections::BTreeMap;

use crate::document::{
    ChapterVariant, DiagramDocument, DiagramExplanation, DiagramSheet, Difference, Invariant, LoopCount, Scenario, Term, Walkthrough,
    WalkthroughChapter, WalkthroughMessage, WalkthroughObject,
};

use super::DocumentFormatError;

/// Reads and writes the JSON form. Reading also normalises: titles, keys, step references, scenario,
/// explanation and walkthrough texts are trimmed, a blank optional one or a blank alias is dropped,
/// and the Mermaid loses the blank lines around it.
pub struct DocumentCodec;

impl DocumentCodec {
    pub fn parse(text: &str) -> Result<DiagramDocument, DocumentFormatError> {
        let document: DiagramDocument = serde_json::from_str(text).map_err(|error| DocumentFormatError(error.to_string()))?;
        Ok(Self::normalise(document))
    }

    pub fn from_value(value: serde_json::Value) -> Result<DiagramDocument, DocumentFormatError> {
        let document: DiagramDocument = serde_json::from_value(value).map_err(|error| DocumentFormatError(error.to_string()))?;
        Ok(Self::normalise(document))
    }

    /// Compact JSON, the form a document is stored in.
    pub fn write(document: &DiagramDocument) -> String {
        serde_json::to_string(document).expect("a DiagramDocument always serialises")
    }

    fn normalise(document: DiagramDocument) -> DiagramDocument {
        DiagramDocument {
            scenario: document.scenario.map(Self::normalise_scenario),
            explanation: document.explanation.map(Self::normalise_explanation),
            sheets: document.sheets.into_iter().map(Self::normalise_sheet).collect(),
        }
    }

    fn normalise_scenario(scenario: Scenario) -> Scenario {
        Scenario {
            situation: scenario.situation.trim().to_string(),
            example: scenario.example.trim().to_string(),
            outcome: scenario.outcome.trim().to_string(),
        }
    }

    fn normalise_explanation(explanation: DiagramExplanation) -> DiagramExplanation {
        DiagramExplanation {
            answer: explanation.answer.trim().to_string(),
            provenance: present(explanation.provenance),
            invariants: explanation.invariants.into_iter().map(Self::normalise_invariant).collect(),
            chapters: explanation.chapters.into_iter().map(Self::normalise_chapter).collect(),
            terms: explanation.terms.into_iter().map(Self::normalise_term).collect(),
            objects: explanation.objects.into_iter().map(Self::normalise_object).collect(),
        }
    }

    fn normalise_invariant(invariant: Invariant) -> Invariant {
        match invariant {
            Invariant::Text(text) => Invariant::Text(text.trim().to_string()),
            Invariant::Linked { text, steps } => Invariant::Linked { text: text.trim().to_string(), steps: trimmed(steps) },
        }
    }

    fn normalise_term(term: Term) -> Term {
        Term {
            term: term.term.trim().to_string(),
            aliases: trimmed(term.aliases).into_iter().filter(|alias| !alias.is_empty()).collect(),
            definition: term.definition.trim().to_string(),
        }
    }

    fn normalise_object(object: WalkthroughObject) -> WalkthroughObject {
        WalkthroughObject {
            name: object.name.trim().to_string(),
            what: object.what.trim().to_string(),
            example: present(object.example),
            runtime: present(object.runtime),
            created_at: present(object.created_at),
            used_at: trimmed(object.used_at),
        }
    }

    fn normalise_chapter(chapter: WalkthroughChapter) -> WalkthroughChapter {
        WalkthroughChapter {
            title: chapter.title.trim().to_string(),
            summary: chapter.summary.trim().to_string(),
            variants: chapter.variants.into_iter().map(|variant| ChapterVariant { name: variant.name.trim().to_string(), ..variant }).collect(),
            differences: chapter.differences.into_iter().map(Self::normalise_difference).collect(),
            ..chapter
        }
    }

    fn normalise_difference(difference: Difference) -> Difference {
        Difference { topic: difference.topic.trim().to_string(), text: difference.text.trim().to_string(), steps: trimmed(difference.steps) }
    }

    fn normalise_sheet(sheet: DiagramSheet) -> DiagramSheet {
        let links: BTreeMap<String, _> = sheet.links.into_iter().map(|(key, sources)| (key.trim().to_string(), sources)).collect();
        DiagramSheet {
            title: present(sheet.title),
            mermaid: sheet.mermaid.trim_matches(['\n', '\r']).to_string(),
            links,
            walkthrough: sheet.walkthrough.map(Self::normalise_walkthrough),
        }
    }

    fn normalise_walkthrough(walkthrough: Walkthrough) -> Walkthrough {
        let messages = walkthrough
            .messages
            .into_iter()
            .map(|(key, message)| {
                let normalised = WalkthroughMessage {
                    explain: present(message.explain),
                    input: present(message.input),
                    output: present(message.output),
                    opens: message.opens,
                    raised_at: present(message.raised_at),
                };
                (key.trim().to_string(), normalised)
            })
            .collect();
        let loops = walkthrough
            .loops
            .into_iter()
            .map(|(key, count)| (key.trim().to_string(), LoopCount { note: count.note.trim().to_string(), ..count }))
            .collect();
        Walkthrough { external: walkthrough.external.iter().map(|id| id.trim().to_string()).collect(), messages, loops }
    }
}

fn trimmed(texts: Vec<String>) -> Vec<String> {
    texts.iter().map(|text| text.trim().to_string()).collect()
}

/// Trimmed, and none when nothing is left.
fn present(text: Option<String>) -> Option<String> {
    text.map(|text| text.trim().to_string()).filter(|text| !text.is_empty())
}

#[cfg(test)]
#[path = "../../tests/unit/format/document_codec_tests.rs"]
mod tests;
