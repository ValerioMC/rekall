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
    /// Refuses a sheet the document does not have, a sheet that is not a sequence, and a message
    /// that is not `#n` or that the sheet does not draw.
    pub fn in_document(document: &DiagramDocument, sheet: usize, message: &str) -> Result<Self> {
        let drawn = document.sheets.get(sheet).ok_or_else(|| RekallError::illegal(format!("The diagram has no sheet {sheet}: its sheets are counted from 0.")))?;
        if drawn.kind() != Some(DiagramKind::Sequence) {
            return Err(RekallError::illegal(format!("Sheet {sheet} is not a sequence, so it has no steps to note.")));
        }
        let number = parse_message(message)?;
        let count = MermaidText::new(&drawn.mermaid).message_count();
        if number > count {
            return Err(RekallError::illegal(format!("Sheet {sheet} has {count} messages, so it has no step #{number}.")));
        }
        Ok(Self { sheet, message: number })
    }

    pub fn key(&self) -> String {
        format!("#{}", self.message)
    }

    /// A document holds at most eight sheets, so a checked index always fits the column.
    pub fn sheet_column(&self) -> i32 {
        i32::try_from(self.sheet).expect("a checked sheet index is below the document's sheet cap")
    }
}

fn parse_message(message: &str) -> Result<u32> {
    let reference = StepReference::parse(message.trim()).map_err(RekallError::illegal)?;
    if reference.sheet != 0 {
        return Err(RekallError::illegal("Write the message as `#n`; the sheet is given on its own."));
    }
    Ok(reference.message)
}
