//! `106`: Antigravity joins Claude Code and Codex as a session provider. SQLite widens a CHECK
//! only by rebuilding the table, so `task` and `run_queue_item` are recreated with the expanded
//! provider check and the new Antigravity queue option columns.

use super::{changeset, exec};

changeset!(AntigravityProvider, "106-antigravity-provider", |manager| {
    exec(manager, &[
        "CREATE TABLE task_antigravity (
            id TEXT NOT NULL CONSTRAINT pk_task PRIMARY KEY,
            label VARCHAR(160) NOT NULL,
            status VARCHAR(20) NOT NULL,
            description VARCHAR(100000),
            project_id TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            title VARCHAR(200) NOT NULL,
            review_state VARCHAR(20) NOT NULL DEFAULT 'OPEN',
            claimed_at TEXT,
            accepted_at TEXT,
            tag_id TEXT CONSTRAINT fk_task_tag REFERENCES tag (id) ON DELETE SET NULL,
            graph_laid_at TEXT,
            release_skipped BOOLEAN NOT NULL DEFAULT 0,
            kind VARCHAR(20) NOT NULL DEFAULT 'TASK',
            epic_id TEXT CONSTRAINT fk_task_epic REFERENCES task (id) ON DELETE SET NULL,
            quick BOOLEAN NOT NULL DEFAULT 0,
            auto_accepted BOOLEAN NOT NULL DEFAULT 0,
            worktree_folder VARCHAR(500),
            number INTEGER NOT NULL DEFAULT 0,
            code VARCHAR(12) NOT NULL DEFAULT '',
            last_work_provider VARCHAR(20),
            merge_awaits_clean_worktree BOOLEAN NOT NULL DEFAULT 0,
            CONSTRAINT fk_task_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE,
            CONSTRAINT uq_task_project_label UNIQUE (project_id, label),
            CONSTRAINT ck_task_status CHECK (status IN ('BACKLOG', 'TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE')),
            CONSTRAINT ck_task_review_state CHECK (review_state IN ('DRAFT', 'OPEN', 'RUNNING', 'CLAIMED', 'DONE')),
            CONSTRAINT ck_task_kind CHECK (kind IN ('TASK', 'EPIC')),
            CONSTRAINT ck_task_last_work_provider CHECK (last_work_provider IN ('CLAUDE', 'CODEX', 'ANTIGRAVITY')))",
        "INSERT INTO task_antigravity (id, label, status, description, project_id, created_at, updated_at, title, review_state, claimed_at, accepted_at, tag_id, graph_laid_at, release_skipped, kind, epic_id, quick, auto_accepted, worktree_folder, number, code, last_work_provider, merge_awaits_clean_worktree)
            SELECT id, label, status, description, project_id, created_at, updated_at, title, review_state, claimed_at, accepted_at, tag_id, graph_laid_at, release_skipped, kind, epic_id, quick, auto_accepted, worktree_folder, number, code, last_work_provider, merge_awaits_clean_worktree FROM task",
        "DROP TABLE task",
        "ALTER TABLE task_antigravity RENAME TO task",
        "CREATE INDEX idx_task_epic ON task (epic_id)",
        "CREATE INDEX ix_task_tag_id ON task (tag_id)",
        "CREATE UNIQUE INDEX uq_task_code ON task (code) WHERE code <> ''",
        "CREATE UNIQUE INDEX uq_task_number ON task (project_id, number) WHERE number > 0",
        "CREATE TABLE run_queue_item_antigravity (
            id TEXT NOT NULL CONSTRAINT pk_run_queue_item PRIMARY KEY,
            task_id TEXT NOT NULL,
            position INTEGER NOT NULL,
            state VARCHAR(20) NOT NULL,
            detail VARCHAR(500),
            started_at TEXT,
            finished_at TEXT,
            created_at TEXT NOT NULL,
            provider VARCHAR(20) NOT NULL DEFAULT 'CLAUDE',
            codex_model VARCHAR(150),
            codex_effort VARCHAR(150),
            codex_skip_permissions BOOLEAN NOT NULL DEFAULT 0,
            claude_options_configured BOOLEAN NOT NULL DEFAULT 0,
            claude_model VARCHAR(150),
            claude_effort VARCHAR(150),
            antigravity_model VARCHAR(150),
            antigravity_skip_permissions BOOLEAN NOT NULL DEFAULT 0,
            CONSTRAINT fk_run_queue_item_task FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE,
            CONSTRAINT ck_run_queue_item_state CHECK (state IN ('QUEUED', 'RUNNING', 'FINISHED', 'SKIPPED', 'FAILED')),
            CONSTRAINT ck_run_queue_item_provider CHECK (provider IN ('CLAUDE', 'CODEX', 'ANTIGRAVITY')))",
        "INSERT INTO run_queue_item_antigravity (id, task_id, position, state, detail, started_at, finished_at, created_at, provider, codex_model, codex_effort, codex_skip_permissions, claude_options_configured, claude_model, claude_effort)
            SELECT id, task_id, position, state, detail, started_at, finished_at, created_at, provider, codex_model, codex_effort, codex_skip_permissions, claude_options_configured, claude_model, claude_effort FROM run_queue_item",
        "DROP TABLE run_queue_item",
        "ALTER TABLE run_queue_item_antigravity RENAME TO run_queue_item",
        "CREATE INDEX ix_run_queue_item_position ON run_queue_item (position)",
        "CREATE INDEX ix_run_queue_item_task_id ON run_queue_item (task_id)",
    ])
    .await
});
