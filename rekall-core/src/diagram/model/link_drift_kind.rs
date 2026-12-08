use serde::Serialize;

/// What became of one cited span. `Shifted` is the only drift repaired without a session: code
/// above it moved and the span, body and symbol are intact at the new lines.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "type", rename_all = "SCREAMING_SNAKE_CASE", rename_all_fields = "camelCase")]
pub enum LinkDriftKind {
    Fresh,
    Shifted { start_line: u32, end_line: u32 },
    Modified,
    SymbolMissing,
    OutOfRange { total_lines: u32 },
    MissingFile,
}
