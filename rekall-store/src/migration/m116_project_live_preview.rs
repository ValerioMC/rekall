//! `116`: whether frontend changes on the project use the external browser live preview flow.
//! Off for every project until a person switches it on.

use super::{changeset, exec};

changeset!(ProjectLivePreview, "116-project-live-preview", |manager| {
    exec(manager, &["ALTER TABLE project ADD COLUMN live_preview BOOLEAN NOT NULL DEFAULT 0"]).await
});
