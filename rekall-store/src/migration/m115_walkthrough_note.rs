//! `115`: what a person pins on a step of a walkthrough, and what a session answers about one. It
//! lives beside the diagram, keyed by sheet and message, so a reconcile that rewrites the document
//! keeps it.

use super::{changeset, exec};

changeset!(WalkthroughNote, "115-walkthrough-note", |manager| {
    exec(manager, &[
        "CREATE TABLE walkthrough_note (
            id TEXT NOT NULL CONSTRAINT pk_walkthrough_note PRIMARY KEY,
            diagram_id TEXT NOT NULL,
            sheet INTEGER NOT NULL,
            message VARCHAR(16) NOT NULL,
            author VARCHAR(20) NOT NULL,
            question VARCHAR(500),
            body VARCHAR(8000) NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            CONSTRAINT fk_walkthrough_note_diagram FOREIGN KEY (diagram_id) REFERENCES diagram (id) ON DELETE CASCADE,
            CONSTRAINT ck_walkthrough_note_author CHECK (author IN ('PERSON', 'SESSION')))",
        "CREATE INDEX ix_walkthrough_note_diagram ON walkthrough_note (diagram_id)",
    ])
    .await
});
