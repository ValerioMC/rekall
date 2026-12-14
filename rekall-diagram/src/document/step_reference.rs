/// A pointer at one step of a walkthrough, written `#n` for message n of sheet 0 or `s#n` for
/// message n of sheet s. Documents keep the string; the validator parses it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct StepReference {
    pub sheet: usize,
    pub message: u32,
}

const EXPECTED_FORM: &str = "write `#n` for message n of sheet 0 or `s#n` for message n of sheet s, like `#4` or `2#3`";

impl StepReference {
    pub fn parse(reference: &str) -> Result<Self, String> {
        let refused = || format!("\"{reference}\" is not a step: {EXPECTED_FORM}");
        let (sheet, message) = reference.split_once('#').ok_or_else(refused)?;
        let sheet = if sheet.is_empty() { 0 } else { decimal::<usize>(sheet).ok_or_else(refused)? };
        match decimal::<u32>(message) {
            None => Err(refused()),
            Some(0) => Err(format!("\"{reference}\" is not a step: messages are numbered from 1")),
            Some(message) => Ok(Self { sheet, message }),
        }
    }
}

/// Digits only: `parse` alone would also take a sign.
fn decimal<T: std::str::FromStr>(text: &str) -> Option<T> {
    if text.is_empty() || !text.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    text.parse().ok()
}

#[cfg(test)]
#[path = "../../tests/unit/document/step_reference_tests.rs"]
mod tests;
