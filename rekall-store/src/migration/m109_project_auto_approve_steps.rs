//! `109`: whether a step a session claims is approved at once, without waiting for a person to
//! tick it. Off for every project until a person switches it on.

use super::{changeset, exec};

changeset!(ProjectAutoApproveSteps, "109-project-auto-approve-steps", |manager| {
    exec(manager, &["ALTER TABLE project ADD COLUMN auto_approve_steps BOOLEAN NOT NULL DEFAULT 0"]).await
});
