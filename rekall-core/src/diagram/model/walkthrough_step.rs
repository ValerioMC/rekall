use rekall_diagram::{DiagramDocument, DiagramKind, MermaidText, StepReference};
use rekall_kernel::{RekallError, Result};

/// A step of a walkthrough a note is pinned to: message `message` of sequence sheet `sheet`, as the
/// document stands when the note is written.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct WalkthroughStep {
    pub sheet: usize,
    pub message: u32,
}

impl WalkthroughStep {
    /// The step `reference` (`#n` or `s#n`) names; refused when the document has no such sheet, the
    /// sheet is not a sequence, or it draws no message n.
    pub fn at(document: &DiagramDocument, reference: &str) -> Result<Self> {
        let StepReference { sheet, message } = StepReference::parse(reference.trim()).map_err(RekallError::illegal)?;
        let drawn = document.sheets.get(sheet).ok_or_else(|| RekallError::illegal(format!("The diagram has no sheet {sheet}: its sheets are counted from 0.")))?;
        if drawn.kind() != Some(DiagramKind::Sequence) {
            return Err(RekallError::illegal(format!("Sheet {sheet} is not a sequence, so it has no steps to note.")));
        }
        let count = MermaidText::new(&drawn.mermaid).message_count();
        if message > count {
            return Err(RekallError::illegal(format!("Sheet {sheet} has {count} messages, so it has no step #{message}.")));
        }
        Ok(Self { sheet, message })
    }

    pub fn key(&self) -> String {
        format!("#{}", self.message)
    }

    /// A document holds at most eight sheets, so a checked index always fits the column.
    pub fn sheet_column(&self) -> i32 {
        i32::try_from(self.sheet).expect("a checked sheet index is below the document's sheet cap")
    }
}
