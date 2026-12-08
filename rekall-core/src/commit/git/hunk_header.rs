use std::collections::BTreeMap;

/// One `@@ -old_start,old_count +new_start,new_count @@` line of a unified diff: which lines of
/// the old file were replaced by which lines of the new one. A count of 0 is a pure insertion
/// (after `old_start`) or a pure deletion.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct HunkHeader {
    pub old_start: u32,
    pub old_count: u32,
    pub new_start: u32,
    pub new_count: u32,
}

impl HunkHeader {
    /// The hunk headers of a `git diff -U0` output, by the file they change (its new path, or its
    /// old one when it was deleted).
    pub fn parse_by_file(diff: &str) -> BTreeMap<String, Vec<HunkHeader>> {
        let mut by_file: BTreeMap<String, Vec<HunkHeader>> = BTreeMap::new();
        let mut current: Option<String> = None;
        for line in diff.lines() {
            if let Some(old) = line.strip_prefix("--- a/") {
                current = Some(old.to_string());
            } else if let Some(new) = line.strip_prefix("+++ b/") {
                current = Some(new.to_string());
            } else if let (Some(file), Some(header)) = (&current, Self::parse(line)) {
                by_file.entry(file.clone()).or_default().push(header);
            }
        }
        by_file
    }

    pub fn parse(line: &str) -> Option<HunkHeader> {
        let ranges = line.strip_prefix("@@ -")?.split(" @@").next()?;
        let (old, new) = ranges.split_once(" +")?;
        let (old_start, old_count) = range_of(old)?;
        let (new_start, new_count) = range_of(new)?;
        Some(HunkHeader { old_start, old_count, new_start, new_count })
    }

    /// The last old line this hunk replaces; none for a pure insertion.
    pub fn old_end(&self) -> Option<u32> {
        (self.old_count > 0).then(|| self.old_start + self.old_count - 1)
    }

    /// How many lines this hunk moves everything below it by.
    pub fn line_delta(&self) -> i64 {
        i64::from(self.new_count) - i64::from(self.old_count)
    }
}

/// `start,count`, or `start` alone for a count of 1.
fn range_of(text: &str) -> Option<(u32, u32)> {
    match text.split_once(',') {
        Some((start, count)) => Some((start.parse().ok()?, count.parse().ok()?)),
        None => Some((text.parse().ok()?, 1)),
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/commit/git/hunk_header_tests.rs"]
mod tests;
