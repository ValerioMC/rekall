use super::{changeset, exec};

changeset!(TaskPrincipleSets, "122-task-principle-set", |manager| {
    exec(manager, &[
        "CREATE TABLE task_principle_set (
            id TEXT NOT NULL CONSTRAINT pk_task_principle_set PRIMARY KEY,
            task_id TEXT NOT NULL,
            step_id TEXT,
            set_id TEXT NOT NULL,
            created_at TEXT NOT NULL,
            CONSTRAINT fk_task_principle_set_task FOREIGN KEY (task_id) REFERENCES task (id) ON DELETE CASCADE,
            CONSTRAINT fk_task_principle_set_step FOREIGN KEY (task_id, step_id) REFERENCES task_step (task_id, id) ON DELETE CASCADE,
            CONSTRAINT fk_task_principle_set_set FOREIGN KEY (set_id) REFERENCES principle_set (id) ON DELETE CASCADE)",
        "CREATE UNIQUE INDEX ux_task_principle_set_step ON task_principle_set (step_id, set_id) WHERE step_id IS NOT NULL",
        "CREATE UNIQUE INDEX ux_task_principle_set_task ON task_principle_set (task_id, set_id) WHERE step_id IS NULL",
        "CREATE INDEX ix_task_principle_set_task ON task_principle_set (task_id, step_id)",
        "CREATE INDEX ix_task_principle_set_set ON task_principle_set (set_id)",
    ])
    .await
});
