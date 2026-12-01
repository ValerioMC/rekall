//! `106`: a change proposed by a restructure carries the run it came from, and a person's decision
//! on what it applied: kept, or reverted.

use super::{changeset, exec};

changeset!(KnowledgeChangeRun, "106-knowledge-change-run", |manager| {
    exec(manager, &[
        "ALTER TABLE knowledge_change ADD COLUMN run_id TEXT",
        "ALTER TABLE knowledge_change ADD COLUMN kept_at TEXT",
        "ALTER TABLE knowledge_change ADD COLUMN reverted_at TEXT",
        "CREATE INDEX ix_knowledge_change_run ON knowledge_change (run_id)",
    ])
    .await
});
