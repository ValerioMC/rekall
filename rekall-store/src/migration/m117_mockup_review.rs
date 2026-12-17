//! `117`: per-task mockup review state, holding session claims while a published mockup waits for approval.

use super::{changeset, exec};

changeset!(MockupReview, "117-mockup-review", |manager| {
    exec(manager, &[
        "CREATE TABLE mockup_review (
            task_id TEXT NOT NULL CONSTRAINT pk_mockup_review PRIMARY KEY,
            state TEXT NOT NULL CONSTRAINT ck_mockup_review_state CHECK (state IN ('WAITING', 'APPROVED')),
            step_id TEXT,
            revision TEXT NOT NULL,
            approved_path TEXT,
            updated_at TEXT NOT NULL,
            CONSTRAINT fk_mockup_review_task FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE,
            CONSTRAINT fk_mockup_review_step FOREIGN KEY (step_id) REFERENCES task_step (id) ON DELETE SET NULL)",
        "CREATE INDEX ix_mockup_review_step ON mockup_review (step_id)",
    ])
    .await
});
