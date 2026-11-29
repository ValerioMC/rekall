use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

string_enum!(
    /// What a change does to its record.
    KnowledgeAction {
        Add = "ADD",
        Rewrite = "REWRITE",
        Remove = "REMOVE",
    }
);
