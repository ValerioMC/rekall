//! `108`: the step that opens a session carries the provider the session runs on.

use super::{changeset, exec};

changeset!(StepSessionProvider, "108-step-session-provider", |manager| {
    exec(manager, &[
        "ALTER TABLE task_step ADD COLUMN session_provider VARCHAR(20) CHECK (session_provider IN ('CLAUDE', 'CODEX', 'ANTIGRAVITY'))",
    ])
    .await
});
