use sea_orm::ConnectionTrait;

use super::{changeset, exec};

const LANGUAGES: [(&str, &str); 11] = [
    ("rust", "*.rs"),
    ("typescript", "*.ts\n*.tsx\n*.mts\n*.vue"),
    ("sql", "*.sql\n**/migration/**\n**/migrations/**"),
    ("javascript", "*.js\n*.jsx\n*.mjs"),
    ("python", "*.py"),
    ("java", "*.java"),
    ("go", "*.go"),
    ("c#", "*.cs"),
    ("swift", "*.swift"),
    ("dart", "*.dart"),
    ("kotlin", "*.kt\n*.kts"),
];

const FRAMEWORKS: [(&str, &str, &str, &str); 8] = [
    ("rust", "axum", "", "axum"),
    ("rust", "seaorm", "", "sea_orm"),
    ("rust", "tauri", "", "tauri"),
    ("rust", "tokio", "", "tokio"),
    ("typescript", "vue", "*.vue", "vue"),
    ("typescript", "pinia", "", "pinia"),
    ("typescript", "zod", "", "zod"),
    ("typescript", "vitest", "*.spec.ts\n*.test.ts", "vitest"),
];

changeset!(PrincipleSetFiles, "121-principle-set-files", |manager| {
    exec(manager, &["ALTER TABLE principle_set ADD COLUMN file_patterns TEXT", "ALTER TABLE principle_set ADD COLUMN package_names TEXT"]).await?;
    let conn = manager.get_connection();
    for (language, files) in LANGUAGES {
        conn.execute_unprepared(&format!(
            "UPDATE principle_set SET file_patterns = '{files}' WHERE parent_id IS NULL AND general = 0 AND lower(name) = '{language}'"
        ))
        .await?;
    }
    for (language, framework, files, packages) in FRAMEWORKS {
        conn.execute_unprepared(&format!(
            "UPDATE principle_set SET file_patterns = nullif('{files}', ''), package_names = '{packages}'
                WHERE lower(name) = '{framework}'
                AND parent_id IN (SELECT id FROM principle_set WHERE parent_id IS NULL AND lower(name) = '{language}')"
        ))
        .await?;
    }
    Ok(())
});
