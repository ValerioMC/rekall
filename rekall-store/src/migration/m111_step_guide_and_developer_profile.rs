//! `111`: a step's explanation for the developer, kept apart from the brief a session works from,
//! and the developer's profile, a single row absent until a person first saves it.

use super::{changeset, exec};

changeset!(StepGuideAndDeveloperProfile, "111-step-guide-and-developer-profile", |manager| {
    exec(manager, &[
        "ALTER TABLE task_step ADD COLUMN guide_markdown TEXT",
        "CREATE TABLE developer_profile (
            id TEXT NOT NULL CONSTRAINT pk_developer_profile PRIMARY KEY,
            role TEXT NOT NULL DEFAULT '',
            familiar_with TEXT NOT NULL DEFAULT '',
            learning TEXT NOT NULL DEFAULT '',
            preferences TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL)",
    ])
    .await
});
