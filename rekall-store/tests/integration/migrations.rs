//! The migrations, run the ways a database meets them: from nothing, from a file a v0.2.x
//! release wrote, and from a file too old to carry forward.

use rekall_kernel::{Id, Instant};
use rekall_store::prelude::*;
use rekall_store::{company, project, run_queue_item, task, task_step, wrapup, SessionProvider};
use sea_orm::sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sea_orm::{ActiveModelTrait, ConnectionTrait, EntityTrait, IntoActiveModel, SqlxSqliteConnector};

#[tokio::test]
async fn a_fresh_schema_holds_every_entity() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let now = Instant::now();

    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let project = project::Model {
        id: Id::random(),
        label: "vega".into(),
        title: "Vega".into(),
        status: ProjectStatus::Active,
        icon: "folder".into(),
        description: None,
        blueprint_markdown: None,
        repo_folder: None,
        auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: String::new(),
        company_id: company.id,
        created_at: now,
        updated_at: now,
    };
    project.clone().into_active_model().insert(db).await.unwrap();
    let task = task::Model::new("report".into(), "Report".into(), project.id, now);
    task.clone().into_active_model().insert(db).await.unwrap();
    let step = task_step::Model::new(task.id, "First".into(), 0, now);
    step.clone().into_active_model().insert(db).await.unwrap();
    wrapup::Model { id: Id::random(), task_id: task.id, body_markdown: "state".into(), written_by: WrapupAuthor::Claude, created_at: now, updated_at: now }
        .into_active_model()
        .insert(db)
        .await
        .unwrap();

    let read = Task::find_by_id(task.id).one(db).await.unwrap().unwrap();
    assert_eq!(read, task);
    let read_step = TaskStep::find_by_id(step.id).one(db).await.unwrap().unwrap();
    assert_eq!(read_step.state, TaskStepState::Draft);

    // Deleting the company takes everything under it.
    Company::delete_by_id(company.id).exec(db).await.unwrap();
    assert_eq!(Task::find().all(db).await.unwrap().len(), 0);
    assert_eq!(TaskStep::find().all(db).await.unwrap().len(), 0);
    assert_eq!(Wrapup::find().all(db).await.unwrap().len(), 0);
}

#[tokio::test]
async fn a_second_task_with_the_same_label_on_a_project_is_refused_by_the_schema_too() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let project = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active,
        icon: "folder".into(), description: None, blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: String::new(),
        company_id: company.id, created_at: now, updated_at: now,
    };
    project.clone().into_active_model().insert(db).await.unwrap();
    task::Model::new("report".into(), "Report".into(), project.id, now).into_active_model().insert(db).await.unwrap();
    let mut again = task::Model::new("report".into(), "Again".into(), project.id, now);
    again.code = "OTHER".into();
    let error = again
        .into_active_model()
        .insert(db)
        .await
        .unwrap_err();
    let mapped = rekall_kernel::RekallError::from(error);
    assert!(mapped.message().contains("task.project_id, task.label"), "{mapped:?}");
}

/// A SQLite file at `path` holding what `script` writes, opened the way an old release left it.
async fn a_file_from(path: &std::path::Path, script: &'static str) {
    let options = SqliteConnectOptions::new().filename(path).create_if_missing(true).foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    sea_orm::sqlx::raw_sql(script).execute(&pool).await.unwrap();
    pool.close().await;
}

async fn table_exists(db: &impl ConnectionTrait, name: &str) -> bool {
    db.query_one_raw(sea_orm::Statement::from_sql_and_values(
        db.get_database_backend(),
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
        [name.into()],
    ))
    .await
    .unwrap()
    .is_some()
}

async fn applied_versions(db: &impl ConnectionTrait) -> Vec<String> {
    db.query_all_raw(sea_orm::Statement::from_string(
        db.get_database_backend(),
        "SELECT version FROM seaql_migrations ORDER BY version",
    ))
    .await
    .unwrap()
    .iter()
    .map(|row| row.try_get_by_index::<String>(0).unwrap())
    .collect()
}

#[tokio::test]
async fn a_database_written_by_v0_2_moves_onto_the_baseline_with_its_rows() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("rekall.db");
    a_file_from(&path, concat!(
        include_str!("fixtures/v0.2-database.sql"),
        "INSERT INTO run_queue_item (id, task_id, position, state, created_at)
         SELECT '00000000-0000-0000-0000-000000000001', id, 0, 'QUEUED', created_at FROM task;"
    )).await;

    let database = rekall_store::open(&path).await.unwrap();
    let db = &database.conn;

    assert_eq!(applied_versions(db).await, ["000-baseline", "031-project-section", "032-project-icon-image", "033-project-component", "034-company-logo-image", "035-mermaid-diagram", "036-token-usage", "037-skill-placement", "038-skill-assignment", "039-step-flow", "040-flow-start-end", "041-token-usage-day", "042-step-max-visits", "043-diagram-walkthrough", "044-connection", "045-connection-proxy", "046-drop-task-revision", "047-vulnerability", "048-exposure-conclusion", "049-deployment-graph", "050-graph-step-place", "051-binding-label", "052-advisory-reach", "053-visit-report", "054-release-on-run", "055-epic", "056-step-session", "057-telemetry-setting", "058-run-queue-session-kind", "059-shared-connection", "060-step-snapshot", "061-done-check", "062-wrapup-version", "063-quick-task", "064-task-dependency", "065-parallel-sessions", "066-task-worktree", "067-task-deviation", "068-drop-orphan-note-links", "069-task-feedback", "070-drop-review-note", "071-feedback-passes", "072-connection-self-signed", "073-revision-target", "074-accept-done-tasks", "075-task-manager", "076-commit-reference-step-kept", "077-foreign-key-indexes", "078-enum-and-scope-checks", "079-step-owned-task-keys", "080-task-tracker-link", "081-pull-request-flow", "082-task-pull-request", "083-pull-request-merged", "084-note-owned-by-task", "085-task-tracker-synced-content", "086-task-code", "087-commit-reference-component", "088-skill-arguments", "089-confluence-connection", "090-component-summary", "091-task-decision", "092-section-context", "093-working-set", "094-context-fill", "095-project-export", "096-tracker-picture", "097-run-queue-provider", "098-task-branch-delivery", "099-run-queue-claude-options", "100-merge-waits-for-clean-worktree", "101-section-coordinate", "102-knowledge-change", "103-knowledge-version", "104-project-knowledge-proposals", "105-project-review-session-writes", "106-antigravity-provider", "107-knowledge-change-run", "108-step-session-provider", "109-project-auto-approve-steps", "110-task-review-feedback", "111-step-guide-and-developer-profile", "112-diagram-commit-hash", "113-automatic-revision", "114-run-queue-auto-switch-provider", "115-walkthrough-note", "116-project-live-preview", "117-mockup-review", "118-principle", "119-principle-layers", "120-principle-general", "121-principle-set-files", "122-task-principle-set"]);
    let task = Task::find().one(db).await.unwrap().unwrap();
    assert_eq!((task.label.as_str(), task.title.as_str()), ("report", "Report"));
    let wrapup = Wrapup::find().one(db).await.unwrap().unwrap();
    assert_eq!(wrapup.body_markdown, "The report renders.");
    assert_eq!(wrapup.task_id, task.id);
    let item = run_queue_item::Entity::find().one(db).await.unwrap().unwrap();
    assert_eq!(item.task_id, task.id);
    assert_eq!(item.provider, SessionProvider::Claude);
    assert_eq!((item.codex_model, item.codex_effort, item.codex_skip_permissions), (None, None, false));
    assert_eq!((item.claude_options_configured, item.claude_model, item.claude_effort), (false, None, None));
    let versions = rekall_store::wrapup::wrapup_version::Entity::find().all(db).await.unwrap();
    assert_eq!(versions.len(), 1, "an existing wrapup starts with its text as its first version");
    assert_eq!((versions[0].number, versions[0].body_markdown.as_str()), (1, "The report renders."));
    assert!(!table_exists(db, "task_revision").await, "earlier versions of a text are no longer kept");
}

#[tokio::test]
async fn a_database_on_the_baseline_opens_again_unchanged() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("rekall.db");
    rekall_store::open(&path).await.unwrap().close().await.unwrap();

    let database = rekall_store::open(&path).await.unwrap();

    assert_eq!(applied_versions(&database.conn).await, ["000-baseline", "031-project-section", "032-project-icon-image", "033-project-component", "034-company-logo-image", "035-mermaid-diagram", "036-token-usage", "037-skill-placement", "038-skill-assignment", "039-step-flow", "040-flow-start-end", "041-token-usage-day", "042-step-max-visits", "043-diagram-walkthrough", "044-connection", "045-connection-proxy", "046-drop-task-revision", "047-vulnerability", "048-exposure-conclusion", "049-deployment-graph", "050-graph-step-place", "051-binding-label", "052-advisory-reach", "053-visit-report", "054-release-on-run", "055-epic", "056-step-session", "057-telemetry-setting", "058-run-queue-session-kind", "059-shared-connection", "060-step-snapshot", "061-done-check", "062-wrapup-version", "063-quick-task", "064-task-dependency", "065-parallel-sessions", "066-task-worktree", "067-task-deviation", "068-drop-orphan-note-links", "069-task-feedback", "070-drop-review-note", "071-feedback-passes", "072-connection-self-signed", "073-revision-target", "074-accept-done-tasks", "075-task-manager", "076-commit-reference-step-kept", "077-foreign-key-indexes", "078-enum-and-scope-checks", "079-step-owned-task-keys", "080-task-tracker-link", "081-pull-request-flow", "082-task-pull-request", "083-pull-request-merged", "084-note-owned-by-task", "085-task-tracker-synced-content", "086-task-code", "087-commit-reference-component", "088-skill-arguments", "089-confluence-connection", "090-component-summary", "091-task-decision", "092-section-context", "093-working-set", "094-context-fill", "095-project-export", "096-tracker-picture", "097-run-queue-provider", "098-task-branch-delivery", "099-run-queue-claude-options", "100-merge-waits-for-clean-worktree", "101-section-coordinate", "102-knowledge-change", "103-knowledge-version", "104-project-knowledge-proposals", "105-project-review-session-writes", "106-antigravity-provider", "107-knowledge-change-run", "108-step-session-provider", "109-project-auto-approve-steps", "110-task-review-feedback", "111-step-guide-and-developer-profile", "112-diagram-commit-hash", "113-automatic-revision", "114-run-queue-auto-switch-provider", "115-walkthrough-note", "116-project-live-preview", "117-mockup-review", "118-principle", "119-principle-layers", "120-principle-general", "121-principle-set-files", "122-task-principle-set"]);
}

#[tokio::test]
async fn a_queue_from_before_provider_switching_keeps_its_settings_and_defaults_to_opt_out() {
    use rekall_store::migration::Migrator;
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let through_113 = Migrator::migrations().iter().position(|migration| migration.name() == "113-automatic-revision").unwrap() as u32 + 1;
    Migrator::up(&db, Some(through_113)).await.unwrap();
    db.execute_unprepared(
        "INSERT INTO run_queue (id, state, ceiling_percent, skip_permissions, created_at, updated_at)
         VALUES ('00000000-0000-0000-0000-000000000001', 'IDLE', 80, 1, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')",
    ).await.unwrap();

    Migrator::up(&db, None).await.unwrap();

    let queue = RunQueue::find().one(&db).await.unwrap().unwrap();
    assert_eq!(queue.ceiling_percent, Some(80));
    assert!(queue.skip_permissions);
    assert!(!queue.auto_switch_provider);
}

#[tokio::test]
async fn a_database_older_than_v0_2_is_refused_and_left_as_it_was() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("rekall.db");
    a_file_from(
        &path,
        "CREATE TABLE seaql_migrations (version VARCHAR NOT NULL PRIMARY KEY, applied_at BIGINT NOT NULL);
         INSERT INTO seaql_migrations VALUES ('001-core', 0), ('028-diagram', 0);",
    )
    .await;

    let refused = rekall_store::open(&path).await.unwrap_err().to_string();

    assert!(refused.contains("older than v0.2.0") && refused.contains("v0.2.2"), "{refused}");
    let options = SqliteConnectOptions::new().filename(&path);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let conn = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    assert_eq!(applied_versions(&conn).await, ["001-core", "028-diagram"]);
}

#[tokio::test]
async fn checking_a_file_before_a_restore_refuses_one_too_old_without_touching_it() {
    let folder = tempfile::tempdir().unwrap();
    let old = folder.path().join("old.db");
    a_file_from(&old, "CREATE TABLE seaql_migrations (version VARCHAR NOT NULL PRIMARY KEY, applied_at BIGINT NOT NULL);
                       INSERT INTO seaql_migrations VALUES ('028-diagram', 0);").await;
    let current = folder.path().join("current.db");
    a_file_from(&current, include_str!("fixtures/v0.2-database.sql")).await;

    assert!(rekall_store::check_openable(&old).await.unwrap_err().to_string().contains("v0.2.2"));
    rekall_store::check_openable(&current).await.unwrap();

    let options = SqliteConnectOptions::new().filename(&current);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let conn = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    assert_eq!(applied_versions(&conn).await.len(), 41, "a check writes nothing");
}

#[tokio::test]
async fn a_binding_made_before_051_takes_its_connections_label_and_a_project_may_then_bind_it_twice() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_051 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "051-binding-label").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_051)).await.unwrap();
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c', 'Acme', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c', 't', 't')",
        "INSERT INTO external_connection (id, company_id, label, title, kind, base_url, secret_ref, created_at, updated_at) VALUES ('g', 'c', 'gitlab', 'GitLab', 'GITLAB', 'https://gitlab.example.com', 'connection-g', 't', 't')",
        "INSERT INTO project_connection (id, project_id, connection_id, target, created_at, updated_at) VALUES ('b', 'p', 'g', 'acme/vega', 't', 't')",
    ] {
        db.execute_unprepared(statement).await.unwrap();
    }

    rekall_store::migration::Migrator::up(&db, None).await.unwrap();

    let label = db
        .query_one_raw(sea_orm::Statement::from_string(db.get_database_backend(), "SELECT label FROM project_connection WHERE id = 'b'"))
        .await
        .unwrap()
        .unwrap()
        .try_get_by_index::<String>(0)
        .unwrap();
    assert_eq!(label, "gitlab");
    db.execute_unprepared("INSERT INTO project_connection (id, project_id, connection_id, label, target, created_at, updated_at) VALUES ('b2', 'p', 'g', 'billing', 'acme/billing', 't', 't')")
        .await
        .unwrap();
    assert!(db
        .execute_unprepared("INSERT INTO project_connection (id, project_id, connection_id, label, created_at, updated_at) VALUES ('b3', 'p', 'g', 'billing', 't', 't')")
        .await
        .is_err());
}

#[tokio::test]
async fn an_exposure_judged_before_052_keeps_its_verdict_and_a_second_version_of_its_package_may_join_it() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_052 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "052-advisory-reach").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_052)).await.unwrap();
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c', 'Acme', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c', 't', 't')",
        "INSERT INTO security_advisory (id, ghsa_id, summary, description, url, published_at, affected_json, created_at, updated_at) VALUES ('a', 'GHSA-aaaa-aaaa-aaaa', 'RCE', '', 'u', 't', '[]', 't', 't')",
        "INSERT INTO vulnerability_exposure (id, project_id, advisory_id, ecosystem, package_name, package_version, verdict, reasoning, conclusion, assessed_at, created_at, updated_at) VALUES ('e', 'p', 'a', 'RUST', 'hashbrown', '0.12.3', 'NOT_AFFECTED', 'never called', 'Vega never hashes input.', 't', 't', 't')",
    ] {
        db.execute_unprepared(statement).await.unwrap();
    }

    rekall_store::migration::Migrator::up(&db, None).await.unwrap();

    let kept = db
        .query_one_raw(sea_orm::Statement::from_string(db.get_database_backend(), "SELECT verdict || '|' || conclusion || '|' || severity FROM vulnerability_exposure JOIN security_advisory ON security_advisory.id = advisory_id WHERE vulnerability_exposure.id = 'e'"))
        .await
        .unwrap()
        .unwrap()
        .try_get_by_index::<String>(0)
        .unwrap();
    assert_eq!(kept, "NOT_AFFECTED|Vega never hashes input.|CRITICAL");
    db.execute_unprepared("INSERT INTO vulnerability_exposure (id, project_id, advisory_id, ecosystem, package_name, package_version, created_at, updated_at) VALUES ('e2', 'p', 'a', 'RUST', 'hashbrown', '0.14.5', 't', 't')")
        .await
        .unwrap();
    assert!(db
        .execute_unprepared("INSERT INTO vulnerability_exposure (id, project_id, advisory_id, ecosystem, package_name, package_version, created_at, updated_at) VALUES ('e3', 'p', 'a', 'RUST', 'hashbrown', '0.14.5', 't', 't')")
        .await
        .is_err());
}

async fn text_rows(db: &impl ConnectionTrait, sql: &str) -> Vec<String> {
    db.query_all_raw(sea_orm::Statement::from_string(db.get_database_backend(), sql))
        .await
        .unwrap()
        .iter()
        .map(|row| row.try_get_by_index::<String>(0).unwrap())
        .collect()
}

#[tokio::test]
async fn a_connection_owned_by_a_company_before_059_is_shared_with_it_and_a_repeated_label_is_renamed() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_059 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "059-shared-connection").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_059)).await.unwrap();
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('acme', 'Acme', 't', 't'), ('globex', 'Globex', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'acme', 't', 't')",
        "INSERT INTO external_connection (id, company_id, label, title, kind, base_url, secret_ref, created_at, updated_at) VALUES
            ('acme-gitlab', 'acme', 'gitlab', 'GitLab', 'GITLAB', 'https://gitlab.example.com', 'connection-1', '2024-01-01', 't'),
            ('globex-gitlab', 'globex', 'gitlab', 'GitLab', 'GITLAB', 'https://gitlab.example.com', 'connection-2', '2024-02-01', 't'),
            ('globex-taken', 'globex', 'gitlab-2', 'Other', 'GITLAB', 'https://gitlab.example.com', 'connection-3', '2024-03-01', 't')",
        "INSERT INTO project_connection (id, project_id, connection_id, label, target, created_at, updated_at) VALUES ('b', 'p', 'acme-gitlab', 'gitlab', 'acme/vega', 't', 't')",
    ] {
        db.execute_unprepared(statement).await.unwrap();
    }

    rekall_store::migration::Migrator::up(&db, None).await.unwrap();

    assert_eq!(
        text_rows(&db, "SELECT id || ':' || label FROM external_connection ORDER BY id").await,
        ["acme-gitlab:gitlab", "globex-gitlab:gitlab-3", "globex-taken:gitlab-2"]
    );
    assert_eq!(
        text_rows(&db, "SELECT connection_id || '>' || company_id FROM connection_company ORDER BY connection_id").await,
        ["acme-gitlab>acme", "globex-gitlab>globex", "globex-taken>globex"]
    );
    assert!(db.execute_unprepared("SELECT company_id FROM external_connection").await.is_err(), "the connection no longer carries a company");
    assert_eq!(text_rows(&db, "SELECT connection_id FROM project_connection").await, ["acme-gitlab"]);
    assert!(db
        .execute_unprepared("INSERT INTO external_connection (id, label, title, kind, secret_ref, created_at, updated_at) VALUES ('x', 'gitlab', 'Again', 'KUBERNETES', 'connection-4', 't', 't')")
        .await
        .is_err());
}

#[tokio::test]
async fn a_changes_note_on_one_task_becomes_that_tasks_deviation_and_leaves_the_notes() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_067 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "067-task-deviation").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_067)).await.unwrap();
    let note = |id: &str, title: &str| {
        format!("INSERT INTO document (id, title, kind, body_markdown, context_mode, created_at, updated_at) VALUES ('{id}', '{title}', 'notes', 'body of {id}', 'FULL', '2026-10-01T09:00:00.000000Z', '2026-10-01T09:00:00.000000Z')")
    };
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c', 'Acme', 't', 't')".to_string(),
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c', 't', 't')".to_string(),
        "INSERT INTO task (id, label, title, status, project_id, created_at, updated_at) VALUES ('00000000-0000-0000-0000-0000000000a1', 'one', 'One', 'TODO', 'p', 't', 't')".to_string(),
        "INSERT INTO task (id, label, title, status, project_id, created_at, updated_at) VALUES ('00000000-0000-0000-0000-0000000000a2', 'two', 'Two', 'TODO', 'p', 't', 't')".to_string(),
        note("00000000-0000-0000-0000-0000000000b3", "Step-3-Changes.md"),
        note("00000000-0000-0000-0000-0000000000b4", "step-4-changes.md"),
        note("00000000-0000-0000-0000-0000000000b5", "step-x-changes.md"),
        note("00000000-0000-0000-0000-0000000000b6", "analysis.md"),
        "INSERT INTO document_task (document_id, task_id, position) VALUES ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a1', 0), ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000a1', 1), ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000a2', 0), ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-0000000000a1', 2), ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000a1', 3)".to_string(),
    ] {
        db.execute_unprepared(&statement).await.unwrap();
    }

    rekall_store::migration::Migrator::up(&db, None).await.unwrap();

    let deviations = TaskDeviation::find().all(&db).await.unwrap();
    assert_eq!(deviations.len(), 1, "only a note on one task moves");
    assert_eq!((deviations[0].step_number, deviations[0].body_markdown.as_str()), (3, "body of 00000000-0000-0000-0000-0000000000b3"));
    let mut notes: Vec<String> = Document::find().all(&db).await.unwrap().into_iter().map(|note| note.title).collect();
    notes.sort();
    assert_eq!(notes, ["analysis.md", "step-4-changes.md", "step-4-changes.md", "step-x-changes.md"], "084 then gives the note on two tasks one copy per task");
    assert_eq!(dangling_references(&db).await, 0, "the moved note takes its task link with it");
}

#[tokio::test]
async fn a_note_link_left_behind_by_the_first_067_is_removed() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_068 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "068-drop-orphan-note-links").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_068)).await.unwrap();
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c', 'Acme', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c', 't', 't')",
        "INSERT INTO task (id, label, title, status, project_id, created_at, updated_at) VALUES ('00000000-0000-0000-0000-0000000000a1', 'one', 'One', 'TODO', 'p', 't', 't')",
        "INSERT INTO document_task (document_id, task_id, position) VALUES ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a1', 0)",
    ] {
        db.execute_unprepared(statement).await.unwrap();
    }
    assert_eq!(dangling_references(&db).await, 1);

    rekall_store::migration::Migrator::up(&db, None).await.unwrap();

    assert_eq!(dangling_references(&db).await, 0);
}

async fn dangling_references(db: &impl ConnectionTrait) -> usize {
    db.query_all_raw(sea_orm::Statement::from_string(db.get_database_backend(), "PRAGMA foreign_key_check")).await.unwrap().len()
}

#[tokio::test]
async fn feedback_written_apart_from_the_description_is_dropped_and_a_revision_takes_the_plan_or_the_work() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_073 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "073-revision-target").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_073)).await.unwrap();
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c', 'Acme', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c', 't', 't')",
        "INSERT INTO task (id, label, title, status, project_id, review_state, created_at, updated_at) VALUES ('planned', 'planned', 'Planned', 'TODO', 'p', 'OPEN', 't', 't')",
        "INSERT INTO task (id, label, title, status, project_id, review_state, created_at, updated_at) VALUES ('plain', 'plain', 'Plain', 'TODO', 'p', 'OPEN', 't', 't')",
        "INSERT INTO task_step (id, task_id, title, position, created_at, updated_at) VALUES ('s', 'planned', 'Step', 1, 't', 't')",
        "INSERT INTO task_feedback (id, task_id, seq, kind, state, quoted_markdown, body_markdown, created_at, updated_at) VALUES ('f1', 'planned', 1, 'REVISION', 'APPLIED', 'before', 'after', 't', 't')",
        "INSERT INTO task_feedback (id, task_id, seq, kind, state, body_markdown, created_at, updated_at) VALUES ('f2', 'planned', 2, 'PLAN', 'PENDING', 'split step 3', 't', 't')",
        "INSERT INTO task_feedback (id, task_id, seq, kind, state, quoted_markdown, body_markdown, created_at, updated_at) VALUES ('f3', 'plain', 1, 'REVISION', 'PENDING', 'before', 'after', 't', 't')",
        "INSERT INTO task_feedback (id, task_id, seq, kind, state, body_markdown, created_at, updated_at) VALUES ('f4', 'plain', 2, 'IMPLEMENTATION', 'APPLIED', 'the totals are wrong', 't', 't')",
    ] {
        db.execute_unprepared(statement).await.unwrap();
    }

    rekall_store::migration::Migrator::up(&db, None).await.unwrap();

    let rows = text_rows(&db, "SELECT task_id || '|' || seq || '|' || kind FROM task_feedback ORDER BY task_id, seq").await;
    assert_eq!(rows, ["plain|1|IMPLEMENTATION", "planned|1|PLAN"]);
    let followed = text_rows(&db, "SELECT name FROM pragma_table_info('task_feedback') WHERE name = 'follows_seq'").await;
    assert!(followed.is_empty(), "073 drops follows_seq");
}

#[tokio::test]
async fn a_task_in_done_before_074_has_its_steps_and_review_line_accepted() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_074 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "074-accept-done-tasks").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_074)).await.unwrap();
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c', 'Acme', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c', 't', 't')",
        "INSERT INTO task (id, label, title, status, project_id, review_state, created_at, updated_at) VALUES ('planned', 'planned', 'Planned', 'DONE', 'p', 'OPEN', 't', 'u')",
        "INSERT INTO task (id, label, title, status, project_id, review_state, created_at, updated_at) VALUES ('plain', 'plain', 'Plain', 'DONE', 'p', 'OPEN', 't', 'u')",
        "INSERT INTO task (id, label, title, status, project_id, review_state, created_at, updated_at) VALUES ('working', 'working', 'Working', 'IN_PROGRESS', 'p', 'OPEN', 't', 'u')",
        "INSERT INTO task_step (id, task_id, title, position, state, created_at, updated_at) VALUES ('s1', 'planned', 'Open', 0, 'OPEN', 't', 'u')",
        "INSERT INTO task_step (id, task_id, title, position, state, created_at, updated_at) VALUES ('s2', 'planned', 'Claimed', 1, 'CLAIMED', 't', 'u')",
        "INSERT INTO task_step (id, task_id, title, position, state, created_at, updated_at) VALUES ('s3', 'planned', 'Draft', 2, 'DRAFT', 't', 'u')",
        "INSERT INTO task_step (id, task_id, title, position, state, created_at, updated_at) VALUES ('s4', 'working', 'Open', 0, 'OPEN', 't', 'u')",
    ] {
        db.execute_unprepared(statement).await.unwrap();
    }

    rekall_store::migration::Migrator::up(&db, None).await.unwrap();

    let steps = text_rows(&db, "SELECT id || '|' || state FROM task_step ORDER BY id").await;
    assert_eq!(steps, ["s1|DONE", "s2|DONE", "s3|DRAFT", "s4|OPEN"]);
    let tasks = text_rows(&db, "SELECT id || '|' || review_state || '|' || COALESCE(accepted_at, '-') FROM task ORDER BY id").await;
    assert_eq!(tasks, ["plain|DONE|u", "planned|OPEN|-", "working|OPEN|-"]);
}

#[tokio::test]
async fn deleting_a_step_keeps_the_commits_logged_against_it_and_deleting_the_task_removes_them() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    let now = Instant::now();
    let company = company::Model { id: Id::random(), name: "Acme".into(), description: None, created_at: now, updated_at: now };
    company.clone().into_active_model().insert(db).await.unwrap();
    let project = project::Model {
        id: Id::random(), label: "vega".into(), title: "Vega".into(), status: ProjectStatus::Active,
        icon: "folder".into(), description: None, blueprint_markdown: None, repo_folder: None, auto_commit: false, main_branch: None, pull_request_flow: false, knowledge_proposals: true, review_session_writes: false, auto_approve_steps: false, live_preview: false, task_key: String::new(),
        company_id: company.id, created_at: now, updated_at: now,
    };
    project.clone().into_active_model().insert(db).await.unwrap();
    let task = task::Model::new("report".into(), "Report".into(), project.id, now);
    task.clone().into_active_model().insert(db).await.unwrap();
    let step = task_step::Model::new(task.id, "First".into(), 0, now);
    step.clone().into_active_model().insert(db).await.unwrap();
    let commit = rekall_store::commit_reference::Model {
        id: Id::random(), task_id: task.id, step_id: Some(step.id), component_id: None, commit_hash: "abc123".into(),
        comment: "feat: first".into(), diff: None, in_context: false, created_at: now,
    };
    commit.clone().into_active_model().insert(db).await.unwrap();

    TaskStep::delete_by_id(step.id).exec(db).await.unwrap();

    let kept = rekall_store::commit_reference::Entity::find_by_id(commit.id).one(db).await.unwrap().unwrap();
    assert_eq!((kept.task_id, kept.step_id), (task.id, None));

    Task::delete_by_id(task.id).exec(db).await.unwrap();
    assert!(rekall_store::commit_reference::Entity::find_by_id(commit.id).one(db).await.unwrap().is_none());
}

#[tokio::test]
async fn a_commit_logged_before_076_survives_the_rebuild_of_its_table() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_076 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "076-commit-reference-step-kept").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_076)).await.unwrap();
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c', 'Acme', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c', 't', 't')",
        "INSERT INTO task (id, label, title, status, project_id, created_at, updated_at) VALUES ('t', 'report', 'Report', 'TODO', 'p', 't', 't')",
        "INSERT INTO task_step (id, task_id, title, position, created_at, updated_at) VALUES ('s', 't', 'First', 0, 't', 't')",
        "INSERT INTO commit_reference (id, task_id, step_id, commit_hash, comment, created_at, diff, in_context) VALUES ('k', 't', 's', 'abc123', 'feat: first', 't', 'the diff', 1)",
    ] {
        db.execute_unprepared(statement).await.unwrap();
    }

    rekall_store::migration::Migrator::up(&db, None).await.unwrap();

    let row = db
        .query_one_raw(sea_orm::Statement::from_string(
            db.get_database_backend(),
            "SELECT task_id, step_id, commit_hash, diff, in_context FROM commit_reference WHERE id = 'k'",
        ))
        .await
        .unwrap()
        .unwrap();
    assert_eq!(row.try_get_by_index::<String>(0).unwrap(), "t");
    assert_eq!(row.try_get_by_index::<String>(1).unwrap(), "s");
    assert_eq!(row.try_get_by_index::<String>(2).unwrap(), "abc123");
    assert_eq!(row.try_get_by_index::<String>(3).unwrap(), "the diff");
    assert!(row.try_get_by_index::<bool>(4).unwrap());
}

const REBUILT_BY_078: [&str; 8] = ["project", "task", "task_step", "run_queue", "run_queue_item", "external_connection", "task_feedback", "document"];

async fn shape_of(db: &impl ConnectionTrait, table: &str) -> Vec<String> {
    let mut shape = Vec::new();
    for (sql, columns) in [
        ("SELECT name, type, \"notnull\", dflt_value, pk FROM pragma_table_info(?)", 5),
        ("SELECT \"from\", \"table\", \"to\", on_delete FROM pragma_foreign_key_list(?)", 4),
        ("SELECT name, \"unique\", partial FROM pragma_index_list(?)", 3),
    ] {
        let rows = db.query_all_raw(sea_orm::Statement::from_sql_and_values(db.get_database_backend(), sql, [table.into()])).await.unwrap();
        for row in rows {
            let cells: Vec<String> = (0..columns).map(|at| row.try_get_by_index::<Option<String>>(at).ok().flatten().or_else(|| row.try_get_by_index::<i64>(at).ok().map(|n| n.to_string())).unwrap_or_default()).collect();
            shape.push(format!("{sql} :: {}", cells.join("|")));
        }
    }
    shape.sort();
    shape
}

#[tokio::test]
async fn the_checks_of_078_leave_every_rebuilt_table_with_its_columns_keys_and_indexes() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_078 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "078-enum-and-scope-checks").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_078)).await.unwrap();
    let mut before = Vec::new();
    for table in REBUILT_BY_078 {
        before.push(shape_of(&db, table).await);
    }

    rekall_store::migration::Migrator::up(&db, Some(1)).await.unwrap();

    for (table, shape_before) in REBUILT_BY_078.iter().zip(before) {
        assert_eq!(shape_of(&db, table).await, shape_before, "{table} changed shape");
    }
}

#[tokio::test]
async fn the_schema_refuses_an_unknown_status() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c', 'Acme', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c', 't', 't')",
    ] {
        db.execute_unprepared(statement).await.unwrap();
    }

    let unknown_status = db
        .execute_unprepared("INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('q', 'site', 'Site', 'WANDERING', 'folder', 0, 'c', 't', 't')")
        .await;

    assert!(unknown_status.unwrap_err().to_string().contains("CHECK"));
}

#[tokio::test]
async fn a_visit_that_names_another_tasks_step_is_refused() {
    let database = rekall_store::open_temporary().await.unwrap();
    let db = &database.conn;
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c', 'Acme', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c', 't', 't')",
        "INSERT INTO task (id, label, title, status, project_id, created_at, updated_at) VALUES ('t1', 'report', 'Report', 'TODO', 'p', 't', 't')",
        "INSERT INTO task (id, label, title, status, project_id, created_at, updated_at) VALUES ('t2', 'export', 'Export', 'TODO', 'p', 't', 't')",
        "INSERT INTO task_step (id, task_id, title, position, created_at, updated_at) VALUES ('s1', 't1', 'First', 0, 't', 't')",
    ] {
        db.execute_unprepared(statement).await.unwrap();
    }

    let own = db.execute_unprepared("INSERT INTO step_visit (id, task_id, step_id, ordinal, entered_at) VALUES ('v1', 't1', 's1', 1, 't')").await;
    let other = db.execute_unprepared("INSERT INTO step_visit (id, task_id, step_id, ordinal, entered_at) VALUES ('v2', 't2', 's1', 1, 't')").await;

    own.unwrap();
    assert!(other.unwrap_err().to_string().contains("FOREIGN KEY"));
}

#[tokio::test]
async fn a_note_on_several_tasks_becomes_a_copy_per_task_and_a_note_on_none_is_dropped() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_084 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "084-note-owned-by-task").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_084)).await.unwrap();
    let note = |id: &str, title: &str| {
        format!("INSERT INTO document (id, title, kind, body_markdown, context_mode, created_at, updated_at) VALUES ('{id}', '{title}', 'notes', 'body of {title}', 'REFERENCE', '2026-10-01T09:00:00.000000Z', '2026-10-01T09:00:00.000000Z')")
    };
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c', 'Acme', 't', 't')".to_string(),
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c', 't', 't')".to_string(),
        "INSERT INTO task (id, label, title, status, project_id, created_at, updated_at) VALUES ('00000000-0000-0000-0000-0000000000a1', 'one', 'One', 'TODO', 'p', 't', 't')".to_string(),
        "INSERT INTO task (id, label, title, status, project_id, created_at, updated_at) VALUES ('00000000-0000-0000-0000-0000000000a2', 'two', 'Two', 'TODO', 'p', 't', 't')".to_string(),
        note("00000000-0000-0000-0000-0000000000b1", "shared.md"),
        note("00000000-0000-0000-0000-0000000000b2", "orphan.md"),
        note("00000000-0000-0000-0000-0000000000b3", "single.md"),
        "INSERT INTO document_task (document_id, task_id, position) VALUES ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a1', 0), ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 1), ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2', 0)".to_string(),
    ] {
        db.execute_unprepared(&statement).await.unwrap();
    }

    rekall_store::migration::Migrator::up(&db, None).await.unwrap();

    let mut notes: Vec<(String, String, i32)> =
        Document::find().all(&db).await.unwrap().into_iter().map(|n| (n.title, n.task_id.to_string(), n.position)).collect();
    notes.sort();
    assert_eq!(
        notes,
        [("shared.md".to_string(), "00000000-0000-0000-0000-0000000000a1".to_string(), 1), ("shared.md".to_string(), "00000000-0000-0000-0000-0000000000a2".to_string(), 0), ("single.md".to_string(), "00000000-0000-0000-0000-0000000000a1".to_string(), 0)],
        "one copy of the shared note per task, each at its place on that task; the orphan is gone"
    );
    let copies = Document::find().all(&db).await.unwrap().into_iter().filter(|n| n.title == "shared.md").collect::<Vec<_>>();
    assert!(copies.iter().any(|n| n.id.to_string() == "00000000-0000-0000-0000-0000000000b1"), "the first task keeps the original id");
    assert_ne!(copies[0].id, copies[1].id);
    assert!(copies.iter().all(|n| n.body_markdown == "body of shared.md" && n.context_mode == DocumentContextMode::Reference));
    assert!(!table_exists(&db, "document_task").await);
    assert_eq!(dangling_references(&db).await, 0);
}

#[tokio::test]
async fn projects_get_a_key_and_their_tasks_a_number_when_086_runs() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_086 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "086-task-code").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_086)).await.unwrap();
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c1', 'Acme', 't', 't'), ('c2', 'Globex', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES
            ('p1', 'rekall-vrust', 'Rekall', 'ACTIVE', 'folder', 0, 'c1', '2026-01-01', 't'),
            ('p2', 'rekall-web', 'Rekall web', 'ACTIVE', 'folder', 0, 'c2', '2026-01-02', 't'),
            ('p3', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c1', '2026-01-03', 't')",
        "INSERT INTO task (id, label, title, status, review_state, project_id, release_skipped, kind, quick, auto_accepted, created_at, updated_at) VALUES
            ('t2', 'second', 'Second', 'TODO', 'OPEN', 'p1', 0, 'TASK', 0, 0, '2026-02-02', 't'),
            ('t1', 'first', 'First', 'TODO', 'OPEN', 'p1', 0, 'TASK', 0, 0, '2026-02-01', 't')",
    ] {
        db.execute_unprepared(statement).await.unwrap();
    }

    rekall_store::migration::Migrator::up(&db, None).await.unwrap();

    let keys = scalar_list(&db, "SELECT task_key FROM project ORDER BY created_at").await;
    assert_eq!(keys, ["RV", "RW", "VE"], "the keys are two to four letters and no two projects share one, across companies");
    let codes = scalar_list(&db, "SELECT code FROM task ORDER BY number").await;
    assert_eq!(codes, ["RV-1", "RV-2"]);
    assert_eq!(scalar_list(&db, "SELECT id FROM task ORDER BY number").await, ["t1", "t2"], "tasks are numbered in the order they were created");
}

#[tokio::test]
async fn a_database_at_version_090_gains_the_decision_tables() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("rekall.db");
    let database = rekall_store::open(&path).await.unwrap();
    for statement in [
        "DROP TABLE task_decision_detail",
        "DROP TABLE task_decision_line",
        "DROP TABLE task_decision_option",
        "DROP TABLE task_decision",
        "DELETE FROM seaql_migrations WHERE version = '091-task-decision'",
    ] {
        database.conn.execute_unprepared(statement).await.unwrap();
    }
    database.close().await.unwrap();

    let database = rekall_store::open(&path).await.unwrap();

    assert!(applied_versions(&database.conn).await.contains(&"091-task-decision".to_string()));
    for table in ["task_decision", "task_decision_option", "task_decision_line", "task_decision_detail"] {
        assert!(table_exists(&database.conn, table).await, "{table}");
    }
}

#[tokio::test]
async fn the_sections_a_project_already_has_move_into_one_general_context_when_092_runs() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_092 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "092-section-context").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_092)).await.unwrap();
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c1', 'Acme', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES
            ('p1', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c1', '2026-01-01', 't'),
            ('p2', 'orion', 'Orion', 'ACTIVE', 'folder', 0, 'c1', '2026-01-02', 't')",
        "INSERT INTO project_section (id, project_id, title, body_markdown, position, created_at, updated_at) VALUES
            ('s1', 'p1', 'Deployment', '', 0, '2026-02-01', '2026-02-03'),
            ('s2', 'p1', 'Glossary', '', 1, '2026-02-02', '2026-02-04')",
    ] {
        db.execute_unprepared(statement).await.unwrap();
    }

    rekall_store::migration::Migrator::up(&db, None).await.unwrap();

    assert_eq!(scalar_list(&db, "SELECT project_id || ':' || title FROM section_context").await, ["p1:General"], "a project with no section gets no context");
    assert_eq!(
        scalar_list(&db, "SELECT CAST(COUNT(*) AS TEXT) FROM project_section s JOIN section_context c ON c.id = s.context_id AND c.project_id = s.project_id").await,
        ["2"],
        "every section is held by its own project's context"
    );
    assert_eq!(scalar_list(&db, "SELECT id FROM project_section ORDER BY position").await, ["s1", "s2"], "their order is kept");
}

async fn scalar_list(db: &impl ConnectionTrait, query: &str) -> Vec<String> {
    db.query_all_raw(sea_orm::Statement::from_string(db.get_database_backend(), query))
        .await
        .unwrap()
        .iter()
        .map(|row| row.try_get_by_index::<String>(0).unwrap())
        .collect()
}

#[tokio::test]
async fn principles_written_before_119_become_a_language_filed_under_the_last_topic() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_119 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "119-principle-layers").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_119)).await.unwrap();
    for statement in [
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c', 'Acme', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c', 't', 't')",
        "INSERT INTO principle_set (id, name, created_at, updated_at) VALUES ('s', 'Rust', 't', 't')",
        "INSERT INTO principle (id, set_id, title, body_markdown, created_at, updated_at) VALUES ('r', 's', 'Return errors', 'As values.', 't', 't')",
        "INSERT INTO project_principle_set (project_id, set_id) VALUES ('p', 's')",
    ] {
        db.execute_unprepared(statement).await.unwrap();
    }

    rekall_store::migration::Migrator::up(&db, None).await.unwrap();

    assert_eq!(
        text_rows(&db, "SELECT position || ':' || name FROM principle_topic ORDER BY position").await,
        ["0:Modules", "1:Types", "2:Methods", "3:Interfaces", "4:Errors", "5:Readability", "6:Testing", "7:Other"]
    );
    assert_eq!(text_rows(&db, "SELECT name FROM principle_set WHERE parent_id IS NULL AND general = 0").await, ["Rust"]);
    assert_eq!(text_rows(&db, "SELECT set_id || ':' || name FROM principle JOIN principle_topic ON principle_topic.id = topic_id").await, ["s:Other"]);
    assert_eq!(text_rows(&db, "SELECT project_id || '>' || set_id FROM project_principle_set").await, ["p>s"]);
    let topic = rekall_store::repository::principle_topic::last(&db).await.unwrap();
    assert_eq!(topic.created_at.to_db_string().len(), "2026-01-01T00:00:00.000000Z".len());
}

async fn a_database_before_120(statements: &[&str]) -> sea_orm::DatabaseConnection {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_120 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "120-principle-general").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_120)).await.unwrap();
    for statement in statements {
        db.execute_unprepared(statement).await.unwrap();
    }
    db
}

async fn migrated_to_the_end(db: &sea_orm::DatabaseConnection) {
    use sea_orm_migration::MigratorTrait;
    rekall_store::migration::Migrator::up(db, None).await.unwrap();
}

const SETS_BY_NAME: &str = "SELECT name || ':' || general || ':' || coalesce(parent_id, '-') FROM principle_set ORDER BY name";

#[tokio::test]
async fn a_library_without_general_gains_an_empty_one_that_reads_like_any_set() {
    let db = a_database_before_120(&["INSERT INTO principle_set (id, name, created_at, updated_at) VALUES ('s', 'Rust', 't', 't')"]).await;

    migrated_to_the_end(&db).await;

    assert_eq!(text_rows(&db, SETS_BY_NAME).await, ["General:1:-", "Rust:0:-"]);
    db.execute_unprepared("DELETE FROM principle_set WHERE id = 's'").await.unwrap();
    let sets = rekall_store::repository::principle_set::list_oldest_first(&db).await.unwrap();
    let general = &sets[0];
    assert_eq!((general.name.as_str(), general.general), (rekall_store::principle_set::GENERAL_NAME, true));
    assert_eq!(general.description.as_deref(), Some("Principles for any application, whatever its language."));
}

#[tokio::test]
async fn an_ordinary_language_general_becomes_the_first_level_with_its_principles_and_choices() {
    let db = a_database_before_120(&[
        "INSERT INTO company (id, name, created_at, updated_at) VALUES ('c', 'Acme', 't', 't')",
        "INSERT INTO project (id, label, title, status, icon, auto_commit, company_id, task_key, created_at, updated_at) VALUES ('p', 'vega', 'Vega', 'ACTIVE', 'folder', 0, 'c', 'VG', 't', 't')",
        "INSERT INTO principle_set (id, name, description, created_at, updated_at) VALUES ('g', 'general', 'Mine.', 't', 't')",
        "INSERT INTO principle (id, set_id, topic_id, title, body_markdown, created_at, updated_at) SELECT 'r', 'g', id, 'Refuse first', 'Early.', 't', 't' FROM principle_topic WHERE name = 'Methods'",
        "INSERT INTO principle (id, set_id, topic_id, title, body_markdown, created_at, updated_at) SELECT 'x', 'g', id, 'Left out', 'Text.', 't', 't' FROM principle_topic WHERE name = 'Methods'",
        "INSERT INTO project_principle_set (project_id, set_id) VALUES ('p', 'g')",
        "INSERT INTO project_principle_exclusion (project_id, principle_id) VALUES ('p', 'x')",
    ])
    .await;

    migrated_to_the_end(&db).await;

    assert_eq!(text_rows(&db, "SELECT id || ':' || name || ':' || description || ':' || general FROM principle_set").await, ["g:General:Mine.:1"]);
    assert_eq!(text_rows(&db, "SELECT set_id || '>' || id FROM principle ORDER BY id").await, ["g>r", "g>x"]);
    assert_eq!(text_rows(&db, "SELECT project_id || '>' || set_id FROM project_principle_set").await, ["p>g"]);
    assert_eq!(text_rows(&db, "SELECT principle_id FROM project_principle_exclusion").await, ["x"]);
}

#[tokio::test]
async fn a_language_general_that_holds_frameworks_steps_aside_for_the_first_level() {
    let db = a_database_before_120(&[
        "INSERT INTO principle_set (id, name, created_at, updated_at) VALUES ('g', 'GENERAL', 't', 't')",
        "INSERT INTO principle_set (id, parent_id, name, created_at, updated_at) VALUES ('f', 'g', 'Web', 't', 't')",
    ])
    .await;

    migrated_to_the_end(&db).await;

    assert_eq!(text_rows(&db, SETS_BY_NAME).await, ["General:1:-", "General (language):0:-", "Web:0:g"]);
}

#[tokio::test]
async fn the_library_holds_one_general_and_it_stays_a_first_level() {
    let db = a_database_before_120(&["INSERT INTO principle_set (id, name, created_at, updated_at) VALUES ('s', 'Rust', 't', 't')"]).await;
    migrated_to_the_end(&db).await;

    let second = db.execute_unprepared("INSERT INTO principle_set (id, name, general, created_at, updated_at) VALUES ('x', 'Any', 1, 't', 't')").await;
    let nested = db.execute_unprepared("UPDATE principle_set SET parent_id = 's' WHERE general = 1").await;

    assert!(second.unwrap_err().to_string().contains("UNIQUE"));
    assert!(nested.unwrap_err().to_string().contains("ck_principle_set_general"));
}

#[tokio::test]
async fn the_sets_already_there_are_recognised_by_their_names_after_121() {
    use sea_orm_migration::MigratorTrait;
    let options = SqliteConnectOptions::new().filename(":memory:").foreign_keys(false);
    let pool = SqlitePoolOptions::new().max_connections(1).connect_with(options).await.unwrap();
    let db = SqlxSqliteConnector::from_sqlx_sqlite_pool(pool);
    let before_121 = rekall_store::migration::Migrator::migrations().iter().position(|migration| migration.name() == "121-principle-set-files").unwrap() as u32;
    rekall_store::migration::Migrator::up(&db, Some(before_121)).await.unwrap();
    let rows = [
        ("r", "NULL", "RUST"), ("a", "'r'", "Axum"), ("o", "'r'", "Actix"), ("t", "NULL", "TypeScript"), ("v", "'t'", "vue"),
        ("s", "NULL", "Sql"), ("x", "'t'", "Tauri"), ("f", "NULL", "Fortran"),
    ];
    for (id, parent, name) in rows {
        db.execute_unprepared(&format!("INSERT INTO principle_set (id, parent_id, name, created_at, updated_at) VALUES ('{id}', {parent}, '{name}', 't', 't')")).await.unwrap();
    }

    migrated_to_the_end(&db).await;

    let held = "SELECT id || ':' || coalesce(replace(file_patterns, char(10), ' '), '-') || ':' || coalesce(package_names, '-') FROM principle_set WHERE general = 0 ORDER BY id";
    assert_eq!(
        text_rows(&db, held).await,
        ["a:-:axum", "f:-:-", "o:-:-", "r:*.rs:-", "s:*.sql **/migration/** **/migrations/**:-", "t:*.ts *.tsx *.mts *.vue:-", "v:*.vue:vue", "x:-:-"]
    );
}
