//! `119`: frameworks inside languages, the topics principles are filed under, and the principles a
//! project leaves out. Every principle written before goes under the last topic.

use super::{changeset, exec};

const NEW_ID: &str = "lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))";

const NOW: &str = "strftime('%Y-%m-%dT%H:%M:%f', 'now') || '000Z'";

const TOPICS: [(&str, &str); 8] = [
    ("Modules", "How the code is divided, and which part may depend on which"),
    ("Types", "How a class, struct or enum is shaped, and what it owns"),
    ("Methods", "How one function or method is written: its size, its order, its refusals"),
    ("Interfaces", "What the code exposes or calls: routes, commands, events, messages"),
    ("Errors", "How a failure is represented, reported and logged"),
    ("Readability", "Names, comments, and how complexity is kept low"),
    ("Testing", "What is tested, where tests live, and what they fake"),
    ("Other", "What fits no other topic"),
];

changeset!(PrincipleLayers, "119-principle-layers", |manager| {
    exec(manager, &[
        "CREATE TABLE principle_topic (
            id TEXT NOT NULL CONSTRAINT pk_principle_topic PRIMARY KEY,
            name TEXT NOT NULL,
            hint TEXT,
            position INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL)",
    ])
    .await?;
    for (position, (name, hint)) in TOPICS.iter().enumerate() {
        let topic = format!(
            "INSERT INTO principle_topic (id, name, hint, position, created_at, updated_at)
                VALUES ({NEW_ID}, '{name}', '{hint}', {position}, {NOW}, {NOW})"
        );
        exec(manager, &[&topic]).await?;
    }
    exec(manager, &[
        "ALTER TABLE principle ADD COLUMN topic_id TEXT CONSTRAINT fk_principle_topic REFERENCES principle_topic (id)",
        "UPDATE principle SET topic_id = (SELECT id FROM principle_topic ORDER BY position DESC LIMIT 1)",
        "CREATE INDEX ix_principle_topic ON principle (topic_id)",
        "ALTER TABLE principle_set ADD COLUMN parent_id TEXT CONSTRAINT fk_principle_set_parent REFERENCES principle_set (id)",
        "CREATE INDEX ix_principle_set_parent ON principle_set (parent_id)",
        "CREATE TABLE project_principle_exclusion (
            project_id TEXT NOT NULL,
            principle_id TEXT NOT NULL,
            CONSTRAINT pk_project_principle_exclusion PRIMARY KEY (project_id, principle_id),
            CONSTRAINT fk_project_principle_exclusion_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE,
            CONSTRAINT fk_project_principle_exclusion_principle FOREIGN KEY (principle_id) REFERENCES principle (id) ON DELETE CASCADE)",
        "CREATE INDEX ix_project_principle_exclusion_principle ON project_principle_exclusion (principle_id)",
    ])
    .await
});
