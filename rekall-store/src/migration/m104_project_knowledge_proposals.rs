//! `104`: whether a session finishing work on a project proposes what it adds to the knowledge base.
//! On for every project until a person switches it off.

use super::{changeset, exec};

changeset!(ProjectKnowledgeProposals, "104-project-knowledge-proposals", |manager| {
    exec(manager, &["ALTER TABLE project ADD COLUMN knowledge_proposals BOOLEAN NOT NULL DEFAULT 1"]).await
});
