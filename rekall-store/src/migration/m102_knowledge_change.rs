//! `102`: the changes proposed to a project's knowledge base, one row each, and the tasks already
//! read into it. A change goes with its project; a task's mark goes with the task.

use super::{changeset, exec};

changeset!(KnowledgeChange, "102-knowledge-change", |manager| {
    exec(manager, &[
        "CREATE TABLE knowledge_change (
            id TEXT NOT NULL CONSTRAINT pk_knowledge_change PRIMARY KEY,
            project_id TEXT NOT NULL,
            subject VARCHAR(20) NOT NULL,
            action VARCHAR(20) NOT NULL,
            target_key TEXT NOT NULL,
            before_snapshot TEXT,
            after_snapshot TEXT,
            reason VARCHAR(1000) NOT NULL,
            source_task_codes TEXT NOT NULL,
            state VARCHAR(20) NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            decided_at TEXT,
            CONSTRAINT fk_knowledge_change_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE,
            CONSTRAINT ck_knowledge_change_subject CHECK (subject IN ('PAGE', 'COORDINATE', 'BLUEPRINT', 'COMPONENT')),
            CONSTRAINT ck_knowledge_change_action CHECK (action IN ('ADD', 'REWRITE', 'REMOVE')),
            CONSTRAINT ck_knowledge_change_state CHECK (state IN ('PENDING', 'ACCEPTED', 'REJECTED')))",
        "CREATE INDEX ix_knowledge_change_project ON knowledge_change (project_id, state)",
        "CREATE TABLE knowledge_coverage (
            task_id TEXT NOT NULL CONSTRAINT pk_knowledge_coverage PRIMARY KEY,
            covered_at TEXT NOT NULL,
            CONSTRAINT fk_knowledge_coverage_task FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE)",
    ])
    .await
});
