//! `101`: the "Where to find it" entries of a project's pages. An entry goes with its page and its
//! project, and outlives the connection that reaches it and the task that added it.

use super::{changeset, exec};

changeset!(SectionCoordinate, "101-section-coordinate", |manager| {
    exec(manager, &[
        "CREATE TABLE section_coordinate (
            id TEXT NOT NULL CONSTRAINT pk_section_coordinate PRIMARY KEY,
            project_id TEXT NOT NULL,
            section_id TEXT NOT NULL,
            name VARCHAR(200) NOT NULL,
            address VARCHAR(1000) NOT NULL,
            environment VARCHAR(60) NOT NULL,
            note VARCHAR(500) NOT NULL,
            project_connection_id TEXT,
            source_task_id TEXT,
            position INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            CONSTRAINT fk_section_coordinate_project FOREIGN KEY (project_id) REFERENCES project (id) ON DELETE CASCADE,
            CONSTRAINT fk_section_coordinate_section FOREIGN KEY (section_id) REFERENCES project_section (id) ON DELETE CASCADE,
            CONSTRAINT fk_section_coordinate_connection FOREIGN KEY (project_connection_id) REFERENCES project_connection (id) ON DELETE SET NULL,
            CONSTRAINT fk_section_coordinate_source_task FOREIGN KEY (source_task_id) REFERENCES task (id) ON DELETE SET NULL)",
        "CREATE INDEX ix_section_coordinate_project ON section_coordinate (project_id)",
        "CREATE INDEX ix_section_coordinate_section ON section_coordinate (section_id, position)",
        "CREATE INDEX ix_section_coordinate_connection ON section_coordinate (project_connection_id)",
        "CREATE INDEX ix_section_coordinate_source_task ON section_coordinate (source_task_id)",
    ])
    .await
});
