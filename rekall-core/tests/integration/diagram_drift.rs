//! Drift through the service: a generated diagram records the commit it was written at, its code
//! links are held against the folder and the git diff since, and shift-only drift is relinked in
//! place while edited code is refused for a reconcile. A `diagram:` anchor loads it with that
//! drift for the session that reconciles it.

mod support;

use std::fs;
use std::path::Path;

use rekall_kernel::RekallError;
use rekall_core::diagram::{DiagramFreshness, DiagramService, DiagramTarget, GeneratedDiagram, LinkDriftKind};
use rekall_core::context::{AnchorEntity, ContextRenderer, SessionPurpose};
use rekall_core::ProjectRef;
use sea_orm::ConnectionTrait;
use serde_json::json;
use support::{commit, git, init_with_identity, world, World};

/// `open_session` on lines 3..=6 of `src/broker.rs`, `helper` in `src/helper.rs`.
fn broker(lines_above: usize, body: &str) -> String {
    let padding: String = (0..lines_above).map(|n| format!("// note {n}\n")).collect();
    format!("{padding}use std::fmt;\n\nfn open_session() {{\n    {body}\n    mint()\n}}\n\nfn other() {{}}\n")
}

fn repository() -> tempfile::TempDir {
    let folder = tempfile::tempdir().unwrap();
    init_with_identity(folder.path());
    fs::create_dir_all(folder.path().join("src")).unwrap();
    fs::write(folder.path().join("src/broker.rs"), broker(0, "let token = issue();")).unwrap();
    fs::write(folder.path().join("src/helper.rs"), "fn helper() {}\n").unwrap();
    git(folder.path(), &["add", "-A"]);
    commit(folder.path(), "broker");
    folder
}

fn generated() -> GeneratedDiagram {
    let document = json!({
        "scenario": { "situation": "A terminal opens on a project", "example": "project vega", "outcome": "the helper reads a token" },
        "sheets": [{
            "mermaid": "flowchart LR\n  broker[Broker] --> helper[Helper]",
            "links": {
                "broker": [{ "file": "src/broker.rs", "startLine": 3, "endLine": 6, "symbol": "Broker::open_session" }],
                "helper": [{ "file": "src/helper.rs", "startLine": 1, "endLine": 1, "symbol": "helper" }]
            }
        }]
    });
    GeneratedDiagram {
        target: DiagramTarget::Project { project: ProjectRef::bare("vega") },
        diagram_id: None,
        title: "Connections".into(),
        question: "how connections work".into(),
        document: DiagramService::read_generated_document(document).unwrap(),
    }
}

async fn written(world: &World, folder: &Path) -> rekall_kernel::Id {
    world.project("vega", Some(&folder.to_string_lossy()), false).await;
    world.services.diagrams.write_generated(generated()).await.unwrap().diagram.summary.id
}

#[tokio::test]
async fn a_generated_diagram_records_head_and_reads_fresh_at_it() {
    let world = world().await;
    let folder = repository();
    let id = written(&world, folder.path()).await;

    let head = git(folder.path(), &["rev-parse", "HEAD"]);
    assert_eq!(world.services.diagrams.get(id).await.unwrap().summary.commit_hash, Some(head.clone()));
    let drift = world.services.diagram_drift.check(id).await.unwrap();
    assert_eq!(drift.status, DiagramFreshness::Fresh);
    assert_eq!(drift.current_head, Some(head));
    assert!(drift.drifted_links.is_empty() && !drift.can_relink_lines);
}

#[tokio::test]
async fn lines_added_above_a_function_shift_its_link_and_relinking_moves_it_to_head() {
    let world = world().await;
    let folder = repository();
    let id = written(&world, folder.path()).await;
    fs::write(folder.path().join("src/broker.rs"), broker(20, "let token = issue();")).unwrap();
    git(folder.path(), &["add", "-A"]);
    commit(folder.path(), "notes");

    let drift = world.services.diagram_drift.check(id).await.unwrap();
    assert_eq!(drift.status, DiagramFreshness::Drifted);
    assert_eq!(drift.drifted_links.len(), 1);
    assert_eq!(drift.drifted_links[0].kind, LinkDriftKind::Shifted { start_line: 23, end_line: 26 });
    assert!(drift.can_relink_lines);

    let relinked = world.services.diagram_drift.relink_shifted(id).await.unwrap();
    let source = &relinked.sheets[0].links["broker"][0];
    assert_eq!((source.start_line, source.end_line), (Some(23), Some(26)));
    assert_eq!(relinked.summary.commit_hash, Some(git(folder.path(), &["rev-parse", "HEAD"])));
    assert_eq!(world.services.diagram_drift.check(id).await.unwrap().status, DiagramFreshness::Fresh);
}

#[tokio::test]
async fn a_diagram_written_over_uncommitted_changes_records_no_baseline_and_relinks_only_once_they_are_committed() {
    let world = world().await;
    let folder = repository();
    fs::write(folder.path().join("src/broker.rs"), broker(0, "let token = issue_scoped();")).unwrap();
    let id = written(&world, folder.path()).await;
    assert_eq!(world.services.diagrams.get(id).await.unwrap().summary.commit_hash, None);
    git(folder.path(), &["add", "-A"]);
    commit(folder.path(), "scoped");

    world.database.conn.execute_unprepared(&format!("UPDATE diagram SET commit_hash = '{}'", git(folder.path(), &["rev-parse", "HEAD"]))).await.unwrap();
    fs::write(folder.path().join("src/broker.rs"), broker(5, "let token = issue_scoped();")).unwrap();
    assert!(world.services.diagram_drift.check(id).await.unwrap().can_relink_lines);
    assert!(matches!(world.services.diagram_drift.relink_shifted(id).await, Err(RekallError::Conflict(_))));

    git(folder.path(), &["add", "-A"]);
    commit(folder.path(), "notes");
    let relinked = world.services.diagram_drift.relink_shifted(id).await.unwrap();
    assert_eq!(relinked.sheets[0].links["broker"][0].start_line, Some(8));
}

#[tokio::test]
async fn an_uncommitted_edit_inside_a_function_modifies_its_link_and_relinking_is_refused() {
    let world = world().await;
    let folder = repository();
    let id = written(&world, folder.path()).await;
    fs::write(folder.path().join("src/broker.rs"), broker(0, "let token = issue_scoped(project);")).unwrap();

    let drift = world.services.diagram_drift.check(id).await.unwrap();
    assert_eq!(drift.drifted_links[0].kind, LinkDriftKind::Modified);
    assert!(!drift.can_relink_lines);
    assert!(matches!(world.services.diagram_drift.relink_shifted(id).await, Err(RekallError::Conflict(_))));
}

#[tokio::test]
async fn a_deleted_file_and_a_renamed_function_break_their_links() {
    let world = world().await;
    let folder = repository();
    let id = written(&world, folder.path()).await;
    fs::remove_file(folder.path().join("src/helper.rs")).unwrap();
    let renamed = broker(0, "let token = issue();").replace("open_session", "start_session");
    fs::write(folder.path().join("src/broker.rs"), renamed).unwrap();
    git(folder.path(), &["add", "-A"]);
    commit(folder.path(), "rename");

    let kinds: Vec<LinkDriftKind> = world.services.diagram_drift.check(id).await.unwrap().drifted_links.into_iter().map(|link| link.kind).collect();
    assert_eq!(kinds, vec![LinkDriftKind::Modified, LinkDriftKind::MissingFile]);

    world.services.diagram_drift.relink_shifted(id).await.unwrap_err();
}

#[tokio::test]
async fn a_renamed_function_whose_lines_git_cannot_compare_is_reported_missing_its_symbol() {
    let world = world().await;
    let folder = repository();
    let id = written(&world, folder.path()).await;
    let renamed = broker(0, "let token = issue();").replace("open_session", "start_session");
    fs::write(folder.path().join("src/broker.rs"), renamed).unwrap();
    git(folder.path(), &["add", "-A"]);
    commit(folder.path(), "rename");
    let unknown = "0".repeat(40);
    world.database.conn.execute_unprepared(&format!("UPDATE diagram SET commit_hash = '{unknown}'")).await.unwrap();

    let drift = world.services.diagram_drift.check(id).await.unwrap();
    assert_eq!(drift.drifted_links[0].kind, LinkDriftKind::SymbolMissing);
    assert_eq!(drift.status, DiagramFreshness::Drifted);
}

#[tokio::test]
async fn without_a_folder_or_a_recorded_commit_a_diagram_is_unverified() {
    let world = world().await;
    let folder = repository();
    let id = written(&world, folder.path()).await;
    world.database.conn.execute_unprepared("UPDATE diagram SET commit_hash = NULL").await.unwrap();
    assert_eq!(world.services.diagram_drift.check(id).await.unwrap().status, DiagramFreshness::Unverified);

    world.database.conn.execute_unprepared("UPDATE project SET repo_folder = NULL").await.unwrap();
    let drift = world.services.diagram_drift.check(id).await.unwrap();
    assert_eq!((drift.status, drift.current_head), (DiagramFreshness::Unverified, None));
}

#[tokio::test]
async fn summaries_list_the_drift_of_a_projects_diagrams() {
    let world = world().await;
    let folder = repository();
    let id = written(&world, folder.path()).await;
    fs::remove_file(folder.path().join("src/helper.rs")).unwrap();

    let summaries = world.services.diagram_drift.summaries(Some(world.services.diagrams.get(id).await.unwrap().summary.project_id)).await.unwrap();
    assert_eq!(summaries.len(), 1);
    assert_eq!((summaries[0].status, summaries[0].drifted_count), (DiagramFreshness::Drifted, 1));
    assert!(world.services.diagram_drift.summaries(Some(rekall_kernel::Id::random())).await.unwrap().is_empty());
}

#[tokio::test]
async fn a_diagram_anchor_loads_its_drift_and_document_by_id_or_by_prefix() {
    let world = world().await;
    let folder = repository();
    let id = written(&world, folder.path()).await;
    fs::write(folder.path().join("src/broker.rs"), broker(2, "let token = issue();")).unwrap();

    for value in [id.to_string(), id.to_string()[..8].to_uppercase()] {
        let record = world.services.context.load(Some(AnchorEntity::Diagram), &value, SessionPurpose::Everything).await.unwrap();
        assert_eq!((record.kind.as_str(), record.anchor.clone()), ("Diagram", format!("diagram:{id}")));
        assert_eq!(record.related, vec!["project:vega"]);
        let developer = world.services.context.developer().await.unwrap();
        let out = ContextRenderer.render(&developer, &[record]);
        assert!(out.contains(r#"<diagram-drift status="DRIFTED""#), "{out}");
        assert!(out.contains("shifted to lines 5-8"), "{out}");
        assert!(out.contains("<diagram-document>\n{\"scenario\""), "{out}");
        assert!(out.contains("- `commit`: `"), "{out}");
    }
}

#[tokio::test]
async fn a_diagram_anchor_that_is_too_short_unknown_or_ambiguous_is_refused() {
    let world = world().await;
    world.project("vega", None, false).await;
    world.services.diagrams.write_generated(generated()).await.unwrap();
    let context = &world.services.context;

    assert!(matches!(context.load(Some(AnchorEntity::Diagram), "abc", SessionPurpose::Everything).await, Err(RekallError::UnknownAnchor(_))));
    assert!(matches!(context.load(Some(AnchorEntity::Diagram), "ffffffff", SessionPurpose::Everything).await, Err(RekallError::UnknownAnchor(_))));
    world.services.diagrams.write_generated(generated()).await.unwrap();
    world.database.conn.execute_unprepared("UPDATE diagram SET id = '00000000' || substr(id, 9)").await.unwrap();
    assert!(matches!(context.load(Some(AnchorEntity::Diagram), "00000000", SessionPurpose::Everything).await, Err(RekallError::AmbiguousAnchor { .. })));
}
