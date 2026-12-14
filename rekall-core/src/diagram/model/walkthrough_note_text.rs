use rekall_kernel::{RekallError, Result};

use crate::text_rule;

/// The text of a note or a question, stripped; refused when blank or longer than `max`. `what`
/// names it in the refusal (`An answer`, `A question`).
pub fn walkthrough_note_text(text: &str, max: usize, what: &str) -> Result<String> {
    let kept = text_rule::present(Some(text)).ok_or_else(|| RekallError::illegal(format!("{what} cannot be blank.")))?;
    text_rule::within(kept, max, |length| format!("{what} holds at most {max} characters; this one has {length}."))
}
