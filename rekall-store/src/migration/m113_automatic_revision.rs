use super::{changeset, exec};

changeset!(AutomaticRevision, "113-automatic-revision", |manager| {
    exec(manager, &[
        "CREATE TABLE task_feedback_auto (
            id TEXT NOT NULL CONSTRAINT pk_task_feedback PRIMARY KEY,
            task_id TEXT NOT NULL,
            seq INTEGER NOT NULL,
            kind VARCHAR(20) NOT NULL,
            state VARCHAR(20) NOT NULL,
            quoted_markdown VARCHAR(100000),
            body_markdown VARCHAR(100000) NOT NULL,
            reply_markdown VARCHAR(2000),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            applied_at TEXT, pass INTEGER, taken_at TEXT,
            CONSTRAINT fk_task_feedback_task FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE,
            CONSTRAINT uq_task_feedback_seq UNIQUE (task_id, seq),
            CONSTRAINT ck_task_feedback_kind CHECK (kind IN ('AUTO', 'IMPLEMENTATION', 'PLAN')),
            CONSTRAINT ck_task_feedback_state CHECK (state IN ('PENDING', 'RUNNING', 'APPLIED')))",
        "INSERT INTO task_feedback_auto (id, task_id, seq, kind, state, quoted_markdown, body_markdown, reply_markdown, created_at, updated_at, applied_at, pass, taken_at) SELECT id, task_id, seq, kind, state, quoted_markdown, body_markdown, reply_markdown, created_at, updated_at, applied_at, pass, taken_at FROM task_feedback",
        "DROP TABLE task_feedback",
        "ALTER TABLE task_feedback_auto RENAME TO task_feedback",
    ])
    .await
});
