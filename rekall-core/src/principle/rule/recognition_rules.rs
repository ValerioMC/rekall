use globset::{GlobBuilder, GlobMatcher};
use rekall_kernel::{jstr, RekallError, Result};
use rekall_store::principle_set;

use crate::principle::Recognition;

pub fn stored_lines(written: &[String]) -> Option<String> {
    let lines: Vec<&str> = written.iter().map(|line| jstr::strip(line)).filter(|line| !line.is_empty()).collect();
    (!lines.is_empty()).then(|| lines.join("\n"))
}

pub(in crate::principle) fn lines_of(stored: Option<&str>) -> Vec<String> {
    stored.unwrap_or_default().lines().map(|line| jstr::strip(line).to_string()).filter(|line| !line.is_empty()).collect()
}

pub(in crate::principle) fn file_pattern(pattern: &str) -> Result<GlobMatcher> {
    GlobBuilder::new(pattern)
        .literal_separator(true)
        .build()
        .map(|glob| glob.compile_matcher())
        .map_err(|failure| RekallError::illegal(format!("'{pattern}' is not a file pattern that can be read: {}.", failure.kind())))
}

pub fn require_recognition(set: &principle_set::Model) -> Result<()> {
    let held = Recognition::of(set);
    if set.general && held != Recognition::default() {
        return Err(RekallError::illegal("General takes no file patterns or package names: its principles load for every task."));
    }
    if set.parent_id.is_none() && !held.package_names.is_empty() {
        return Err(RekallError::illegal(format!("'{}' is a language, so it takes no package names. Give them to its frameworks.", set.name)));
    }
    for pattern in &held.file_patterns {
        file_pattern(pattern)?;
    }
    Ok(())
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/rule/recognition_rules_tests.rs"]
mod tests;
