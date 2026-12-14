use super::{changeset, exec};

changeset!(RunQueueAutoSwitchProvider, "114-run-queue-auto-switch-provider", |manager| {
    exec(manager, &["ALTER TABLE run_queue ADD COLUMN auto_switch_provider BOOLEAN NOT NULL DEFAULT 0"]).await
});
