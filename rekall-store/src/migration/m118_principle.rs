//! `118`: coding principles, the shared sets that group them, and what each project adopts or picks.

use super::{changeset, exec};

changeset!(Principle, "118-principle", |manager| {
    exec(manager, &[
        "CREATE TABLE principle_set (
            id TEXT NOT NULL CONSTRAINT pk_principle_set PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL)",
        "CREATE TABLE principle (
            id TEXT NOT NULL CONSTRAINT pk_principle PRIMARY KEY,
            set_id TEXT,
            project_id TEXT,
            title TEXT NOT NULL,
            body_markdown TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            CONSTRAINT ck_principle_owner CHECK ((set_id IS NULL) <> (project_id IS NULL)),
            CONSTRAINT fk_principle_set FOREIGN KEY (set_id) REFERENCES principle_set (id) ON DELETE CASCADE,
            CONSTRAINT fk_principle_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE)",
        "CREATE INDEX ix_principle_set ON principle (set_id)",
        "CREATE INDEX ix_principle_project ON principle (project_id)",
        "CREATE TABLE project_principle_set (
            project_id TEXT NOT NULL,
            set_id TEXT NOT NULL,
            CONSTRAINT pk_project_principle_set PRIMARY KEY (project_id, set_id),
            CONSTRAINT fk_project_principle_set_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE,
            CONSTRAINT fk_project_principle_set_set FOREIGN KEY (set_id) REFERENCES principle_set (id) ON DELETE CASCADE)",
        "CREATE INDEX ix_project_principle_set_set ON project_principle_set (set_id)",
        "CREATE TABLE project_principle (
            project_id TEXT NOT NULL,
            principle_id TEXT NOT NULL,
            CONSTRAINT pk_project_principle PRIMARY KEY (project_id, principle_id),
            CONSTRAINT fk_project_principle_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE,
            CONSTRAINT fk_project_principle_principle FOREIGN KEY (principle_id) REFERENCES principle (id) ON DELETE CASCADE)",
        "CREATE INDEX ix_project_principle_principle ON project_principle (principle_id)",
    ])
    .await
});
