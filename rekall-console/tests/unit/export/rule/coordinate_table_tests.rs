use rekall_export::{Block, ExportPart, MarkdownBlocks};
use rekall_kernel::{Id, Instant};

use super::*;

fn entry(name: &str, address: &str, environment: &str, note: &str) -> section_coordinate::Model {
    let now = Instant::now();
    section_coordinate::Model {
        id: Id::random(), project_id: Id::random(), section_id: Id::random(), name: name.into(), address: address.into(),
        environment: environment.into(), note: note.into(), project_connection_id: None, source_task_id: None, position: 0,
        created_at: now, updated_at: now,
    }
}

/// The text of every cell of the first table the writers would draw, header row first.
fn cells(markdown: &str) -> Vec<Vec<String>> {
    let part = ExportPart { heading: "Monitoring".into(), markdown: markdown.into() };
    let table = MarkdownBlocks::read(&part, &[], &[]).into_iter().find_map(|block| match block {
        Block::Table { header, rows, .. } => Some(std::iter::once(header).chain(rows).collect::<Vec<_>>()),
        _ => None,
    });
    table
        .expect("the markdown holds a table")
        .iter()
        .map(|row| row.iter().map(|cell| cell.iter().map(|run| run.text.as_str()).collect()).collect())
        .collect()
}

#[test]
fn a_page_with_no_entry_is_printed_as_written() {
    assert_eq!(appended_to("Watched in Grafana.", &[]), "Watched in Grafana.");
}

#[test]
fn the_entries_follow_the_page_as_a_table_under_their_own_heading() {
    let dashboard = entry("Payments dashboard", "https://grafana.vega.example/d/payments", "production", "error rate and latency");

    let markdown = appended_to("Watched in Grafana.", &[&dashboard]);

    assert!(markdown.starts_with("Watched in Grafana.\n\n## Where to find it\n\n"), "{markdown}");
    assert_eq!(
        cells(&markdown),
        [
            ["Name", "Address", "Environment", "Note"],
            ["Payments dashboard", "https://grafana.vega.example/d/payments", "production", "error rate and latency"],
        ]
    );
}

#[test]
fn text_that_looks_like_markdown_stays_one_cell_and_reads_as_written() {
    let awkward = entry("a|b *c*", "kubectl get pods | grep `app`", "", "first\nsecond [x](y)");

    assert_eq!(cells(&appended_to("", &[&awkward]))[1], ["a|b *c*", "kubectl get pods | grep `app`", "", "first second [x](y)"]);
}
