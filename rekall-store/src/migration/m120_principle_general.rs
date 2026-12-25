use super::{changeset, exec, NEW_ID, NOW};

changeset!(PrincipleGeneral, "120-principle-general", |manager| {
    exec(manager, &[
        "ALTER TABLE principle_set ADD COLUMN general BOOLEAN NOT NULL DEFAULT 0
            CONSTRAINT ck_principle_set_general CHECK (general IN (0, 1) AND (general = 0 OR parent_id IS NULL))",
        "UPDATE principle_set SET name = 'General (language)'
            WHERE parent_id IS NULL AND lower(name) = 'general'
            AND id IN (SELECT parent_id FROM principle_set WHERE parent_id IS NOT NULL)",
        "UPDATE principle_set SET name = 'General', general = 1
            WHERE id = (SELECT id FROM principle_set WHERE parent_id IS NULL AND lower(name) = 'general' ORDER BY created_at, id LIMIT 1)",
        &format!(
            "INSERT INTO principle_set (id, name, description, general, created_at, updated_at)
                SELECT {NEW_ID}, 'General', 'Principles for any application, whatever its language.', 1, {NOW}, {NOW}
                WHERE NOT EXISTS (SELECT 1 FROM principle_set WHERE general = 1)"
        ),
        "CREATE UNIQUE INDEX uq_principle_set_general ON principle_set (general) WHERE general = 1",
    ])
    .await
});
