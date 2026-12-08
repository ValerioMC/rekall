use std::collections::{BTreeMap, HashMap};

use rekall_diagram::{DiagramDocument, SourceLocation};

use crate::commit::HunkHeader;
use crate::diagram::{LinkDriftKind, LinkDriftView, ProjectFolder};

/// Source files larger than this are not what a span points into.
const MAX_FILE_BYTES: u64 = 4 * 1024 * 1024;
/// Lines above a span still searched for its symbol: attributes and a signature split over lines.
const SYMBOL_MARGIN_LINES: u32 = 3;

/// Inclusive one-based lines.
type Span = (u32, u32);

/// Holds every code link of a document against the folder as it is now and, when the commit it
/// was written at is known, against the diff hunks since then. Disk is read, nothing is written.
pub struct LinkDriftAudit<'a> {
    folder: &'a ProjectFolder,
    hunks: Option<&'a BTreeMap<String, Vec<HunkHeader>>>,
    texts: HashMap<String, Option<Vec<String>>>,
}

impl<'a> LinkDriftAudit<'a> {
    /// The links that no longer match, in document order. `hunks` is none when there is no
    /// commit to compare with: then only the disk, the bounds and the symbols are checked.
    pub fn drifted_links(
        folder: &'a ProjectFolder,
        document: &DiagramDocument,
        hunks: Option<&'a BTreeMap<String, Vec<HunkHeader>>>,
    ) -> Vec<LinkDriftView> {
        let mut audit = Self { folder, hunks, texts: HashMap::new() };
        let mut drifted = Vec::new();
        for (sheet, page) in document.sheets.iter().enumerate() {
            for (key, sources) in &page.links {
                for (source_index, source) in sources.iter().enumerate() {
                    let kind = audit.kind_of(source);
                    if kind != LinkDriftKind::Fresh {
                        drifted.push(LinkDriftView {
                            sheet,
                            key: key.clone(),
                            source_index,
                            file: source.file.clone(),
                            start_line: source.start_line,
                            end_line: source.end_line,
                            symbol: source.symbol.clone(),
                            kind,
                        });
                    }
                }
            }
        }
        drifted
    }

    /// Every file the document cites, as git and the folder compare paths.
    pub fn cited_files(document: &DiagramDocument) -> Vec<String> {
        let mut files: Vec<String> = document
            .sheets
            .iter()
            .flat_map(|sheet| sheet.links.values().flatten())
            .map(|source| SourceLocation::normalise(&source.file))
            .collect();
        files.sort();
        files.dedup();
        files
    }

    fn kind_of(&mut self, source: &SourceLocation) -> LinkDriftKind {
        let file = SourceLocation::normalise(&source.file);
        let original = source.start_line.map(|start| (start, source.end_line.unwrap_or(start)));
        if self.lines_of(&file).is_none() {
            return LinkDriftKind::MissingFile;
        }
        let Some(span) = self.span_now(&file, original) else { return LinkDriftKind::Modified };
        let Some(lines) = self.lines_of(&file) else { return LinkDriftKind::MissingFile };
        let total_lines = u32::try_from(lines.len()).unwrap_or(u32::MAX);
        if span.is_some_and(|(_, end)| end > total_lines) {
            return LinkDriftKind::OutOfRange { total_lines };
        }
        if !symbol_is_within(lines, span, source.symbol.as_deref()) {
            return LinkDriftKind::SymbolMissing;
        }
        match span {
            Some((start_line, end_line)) if span != original => LinkDriftKind::Shifted { start_line, end_line },
            _ => LinkDriftKind::Fresh,
        }
    }

    /// Where the span sits today by the diff: moved by the hunks above it, or none when a hunk
    /// touches it. A link to the whole file is touched by any hunk.
    fn span_now(&self, file: &str, original: Option<Span>) -> Option<Option<Span>> {
        let hunks = self.hunks.and_then(|by_file| by_file.get(file)).map(Vec::as_slice).unwrap_or_default();
        if hunks.is_empty() {
            return Some(original);
        }
        let (start, end) = original?;
        moved_span(start, end, hunks).map(Some)
    }

    fn lines_of(&mut self, file: &str) -> Option<&Vec<String>> {
        if !self.texts.contains_key(file) {
            let read = self.folder.read(file, MAX_FILE_BYTES).ok().map(|text| text.lines().map(str::to_string).collect());
            self.texts.insert(file.to_string(), read);
        }
        self.texts.get(file).and_then(Option::as_ref)
    }
}

/// The span moved by every hunk above it; none when a hunk replaces or inserts lines inside it.
fn moved_span(start: u32, end: u32, hunks: &[HunkHeader]) -> Option<Span> {
    let mut delta: i64 = 0;
    for hunk in hunks {
        match hunk.old_end() {
            None if hunk.old_start >= start && hunk.old_start < end => return None,
            None if hunk.old_start < start => delta += hunk.line_delta(),
            Some(old_end) if hunk.old_start <= end && old_end >= start => return None,
            Some(old_end) if old_end < start => delta += hunk.line_delta(),
            _ => {}
        }
    }
    let start = u32::try_from(i64::from(start) + delta).ok().filter(|line| *line >= 1)?;
    let end = u32::try_from(i64::from(end) + delta).ok()?;
    Some((start, end))
}

/// Whether the symbol's own name (`open_session` of `CredentialBroker::open_session`) still
/// appears in the span or just above it. A link without a symbol always passes.
fn symbol_is_within(lines: &[String], span: Option<Span>, symbol: Option<&str>) -> bool {
    let Some(name) = symbol.and_then(|symbol| symbol.rsplit([':', '.']).next()).map(|name| name.trim().trim_end_matches("()")) else {
        return true;
    };
    if name.is_empty() {
        return true;
    }
    let (first, last) = span.map_or((0, lines.len()), |(start, end)| {
        (start.saturating_sub(SYMBOL_MARGIN_LINES + 1) as usize, (end as usize).min(lines.len()))
    });
    lines[first..last].iter().any(|line| line.contains(name))
}

#[cfg(test)]
#[path = "../../../tests/unit/diagram/model/link_drift_audit_tests.rs"]
mod tests;
