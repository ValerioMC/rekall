use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

string_enum!(
    FeedbackKind {
        Auto = "AUTO",
        Implementation = "IMPLEMENTATION",
        Plan = "PLAN",
    }
);
