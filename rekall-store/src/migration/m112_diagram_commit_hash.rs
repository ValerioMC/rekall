//! `112`: the commit a diagram's code links were written against, so drift since then can be
//! measured. Diagrams stored before it, and imported ones, have none.

use super::{changeset, exec};

changeset!(DiagramCommitHash, "112-diagram-commit-hash", |manager| {
    exec(manager, &["ALTER TABLE diagram ADD COLUMN commit_hash VARCHAR(64)"]).await
});
