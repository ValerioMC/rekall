//! Reads the code a diagram element points at, so the console can show CONCEPT → CODE without
//! leaving the page. It only ever reads inside the diagram's project folder (`ProjectFolder`).

use std::path::{Path, PathBuf};

use rekall_core::Ctx;

use rekall_kernel::{jstr, Id, InternalFailure, RekallError, Result};
use rekall_store::repository as repo;
use rekall_core::diagram::ProjectFolder;
use rekall_core::in_read;

use crate::diagram::{ExcerptScope, SourceExcerptView, SourceLineView};

/// Lines shown either side of the span, so it reads in its surroundings.
const CONTEXT_LINES: u32 = 4;
/// The most lines one excerpt carries; a longer span is cut and flagged.
pub const MAX_LINES: u32 = 400;
/// The most lines a whole-file excerpt carries: a file a person reads in full, not a dump.
pub const WHOLE_FILE_MAX_LINES: u32 = 5000;
/// A file larger than this is not source a person reads, and is refused.
const MAX_FILE_BYTES: u64 = 4 * 1024 * 1024;

#[derive(Clone)]
pub struct SourceExcerptService {
    ctx: Ctx,
}

impl SourceExcerptService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn excerpt(&self, diagram_id: Id, file: &str, start: Option<u32>, end: Option<u32>, scope: ExcerptScope) -> Result<SourceExcerptView> {
        let folder = self.project_folder(diagram_id).await?;
        let file = file.to_string();
        tokio::task::spawn_blocking(move || read_excerpt(&folder, &file, start, end, scope))
            .await
            .map_err(|failed| RekallError::internal(InternalFailure::Background, failed))?
    }

    async fn project_folder(&self, diagram_id: Id) -> Result<PathBuf> {
        in_read!(&self.ctx, |tx| {
            let row = repo::diagram::find_by_id(tx.db(), diagram_id).await?.ok_or_else(|| RekallError::not_found("Diagram", diagram_id))?;
            let project = repo::project::require(tx.db(), row.project_id).await?;
            let folder = project.repo_folder.filter(|folder| !jstr::is_blank(folder)).ok_or_else(|| {
                RekallError::illegal("This diagram's project has no folder, so its code cannot be shown. Set one on the project page.")
            })?;
            Ok::<_, RekallError>(PathBuf::from(jstr::strip(&folder)))
        })
    }
}

/// The excerpt of `file` under `folder`, confined to it: the span with [`CONTEXT_LINES`] around it, or the whole file.
fn read_excerpt(folder: &Path, file: &str, start: Option<u32>, end: Option<u32>, scope: ExcerptScope) -> Result<SourceExcerptView> {
    let text = ProjectFolder::open(folder)?.read(file, MAX_FILE_BYTES)?;
    let all: Vec<&str> = text.lines().collect();
    let total = u32::try_from(all.len()).unwrap_or(u32::MAX);

    let highlight_start = start.map(|line| line.clamp(1, total.max(1)));
    let highlight_end = highlight_start.map(|first| end.unwrap_or(first).clamp(first, total.max(first)));
    let (first, last) = match (scope, highlight_start, highlight_end) {
        (ExcerptScope::Around, Some(first), Some(last)) => (first.saturating_sub(CONTEXT_LINES).max(1), last.saturating_add(CONTEXT_LINES).min(total)),
        _ => (1, total),
    };
    let line_cap = if scope == ExcerptScope::WholeFile { WHOLE_FILE_MAX_LINES } else { MAX_LINES };
    let last_shown = last.min(first.saturating_add(line_cap - 1));
    let lines = (first..=last_shown)
        .filter_map(|number| all.get((number - 1) as usize).map(|text| SourceLineView { number, text: text.to_string() }))
        .collect();
    Ok(SourceExcerptView {
        file: file.to_string(),
        language: language_of(file),
        highlight_start,
        highlight_end,
        total_lines: total,
        lines,
        truncated: last_shown < last,
        out_of_range: [start, end].into_iter().flatten().any(|line| line > total),
    })
}

/// A highlight.js language name from the extension, when it is one the console registers.
fn language_of(file: &str) -> Option<String> {
    let extension = Path::new(file).extension()?.to_str()?.to_ascii_lowercase();
    let language = match extension.as_str() {
        "rs" => "rust",
        "ts" | "tsx" | "mts" => "typescript",
        "js" | "jsx" | "mjs" | "cjs" => "javascript",
        "vue" | "html" | "xml" => "xml",
        "py" => "python",
        "java" => "java",
        "kt" | "kts" => "kotlin",
        "go" => "go",
        "sql" => "sql",
        "json" => "json",
        "yml" | "yaml" => "yaml",
        "toml" => "ini",
        "sh" | "zsh" | "bash" => "bash",
        "css" => "css",
        "md" => "markdown",
        _ => return None,
    };
    Some(language.to_string())
}

#[cfg(test)]
#[path = "../../../tests/unit/diagram/service/source_excerpt_service_tests.rs"]
mod tests;
