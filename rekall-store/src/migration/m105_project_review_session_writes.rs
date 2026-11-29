//! `105`: whether what a session writes directly to a project's pages and components waits for a
//! person's review. Off for every project until a person switches it on.

use super::{changeset, exec};

changeset!(ProjectReviewSessionWrites, "105-project-review-session-writes", |manager| {
    exec(manager, &["ALTER TABLE project ADD COLUMN review_session_writes BOOLEAN NOT NULL DEFAULT 0"]).await
});
