//! A diagram loaded by its anchor: the drift of its code links, whether it still lacks the
//! developer explanation, and its stored document whole, so a session can rewrite it in place.

use crate::context::ContextDiagramView;
use crate::diagram::{DiagramDriftView, DiagramFreshness, LinkDriftKind, LinkDriftView};

use super::super::model::context_renderer::ContextRenderer;
use super::text::attribute;

impl ContextRenderer {
    pub fn render_diagram(&self, diagram: Option<&ContextDiagramView>) -> String {
        let Some(diagram) = diagram else { return String::new() };
        let mut out = String::new();
        if let Some(drift) = &diagram.drift {
            out.push_str(&render_drift(drift));
        }
        if diagram.explanation_missing {
            out.push_str(
                "\n<diagram-explanation missing=\"true\">\nThis walkthrough was stored before explanations existed: \
                 give it an `explanation` (`answer`, `invariants`, `chapters`) when you rewrite it.\n</diagram-explanation>\n",
            );
        }
        out.push_str(&format!("\n<diagram-document>\n{}\n</diagram-document>\n", diagram.document_json));
        out
    }
}

fn render_drift(drift: &DiagramDriftView) -> String {
    let status = match drift.status {
        DiagramFreshness::Fresh => "FRESH",
        DiagramFreshness::Drifted => "DRIFTED",
        DiagramFreshness::Unverified => "UNVERIFIED",
    };
    let head = drift.current_head.as_deref().map(|head| format!(" head=\"{}\"", attribute(head))).unwrap_or_default();
    let mut out = format!("\n<diagram-drift status=\"{status}\"{head} drifted=\"{}\">\n", drift.drifted_links.len());
    for link in &drift.drifted_links {
        out.push_str(&format!("- {}\n", drift_line(link)));
    }
    out.push_str("</diagram-drift>\n");
    out
}

/// `sheets[0].links["broker"][0]`: `src/broker.rs` lines 3-6, `Broker::open_session`: shifted to lines 23-26
fn drift_line(link: &LinkDriftView) -> String {
    let span = match (link.start_line, link.end_line) {
        (Some(start), Some(end)) => format!(" lines {start}-{end}"),
        (Some(start), None) => format!(" line {start}"),
        _ => String::new(),
    };
    let symbol = link.symbol.as_deref().map(|symbol| format!(", `{symbol}`")).unwrap_or_default();
    format!(
        "`sheets[{}].links[{:?}][{}]`: `{}`{span}{symbol}: {}",
        link.sheet,
        link.key,
        link.source_index,
        link.file,
        drift_kind(link.kind)
    )
}

fn drift_kind(kind: LinkDriftKind) -> String {
    match kind {
        LinkDriftKind::Fresh => "fresh".into(),
        LinkDriftKind::Shifted { start_line, end_line } => format!("shifted to lines {start_line}-{end_line}"),
        LinkDriftKind::Modified => "the code inside the span changed".into(),
        LinkDriftKind::SymbolMissing => "the symbol is no longer in the span".into(),
        LinkDriftKind::OutOfRange { total_lines } => format!("past the end of the file ({total_lines} lines)"),
        LinkDriftKind::MissingFile => "the file is gone".into(),
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/context/render/diagrams_tests.rs"]
mod tests;
