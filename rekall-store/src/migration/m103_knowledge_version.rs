//! `103`: the earlier states of a page, a component or a blueprint that an accepted change or a
//! restore replaced, five per record. A record that was removed keeps them, so no key points at it.

use super::{changeset, exec};

changeset!(KnowledgeVersion, "103-knowledge-version", |manager| {
    exec(manager, &[
        "CREATE TABLE knowledge_version (
            id TEXT NOT NULL CONSTRAINT pk_knowledge_version PRIMARY KEY,
            project_id TEXT NOT NULL,
            subject VARCHAR(20) NOT NULL,
            record_id TEXT NOT NULL,
            number INTEGER NOT NULL,
            snapshot TEXT NOT NULL,
            reason VARCHAR(100) NOT NULL,
            source_task_codes TEXT NOT NULL,
            change_id TEXT,
            created_at TEXT NOT NULL,
            CONSTRAINT uq_knowledge_version_record UNIQUE (record_id, number),
            CONSTRAINT fk_knowledge_version_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE,
            CONSTRAINT fk_knowledge_version_change FOREIGN KEY (change_id) REFERENCES knowledge_change (id) ON DELETE SET NULL,
            CONSTRAINT ck_knowledge_version_subject CHECK (subject IN ('PAGE', 'COMPONENT', 'BLUEPRINT')))",
        "CREATE INDEX ix_knowledge_version_project ON knowledge_version (project_id)",
        "CREATE INDEX ix_knowledge_version_change ON knowledge_version (change_id)",
    ])
    .await
});
