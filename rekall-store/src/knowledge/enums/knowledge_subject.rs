use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

string_enum!(
    /// The kind of record in the knowledge base a change is about.
    KnowledgeSubject {
        Page = "PAGE",
        Coordinate = "COORDINATE",
        Blueprint = "BLUEPRINT",
        Component = "COMPONENT",
    }
);
