use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

string_enum!(
    MockupReviewState {
        Waiting = "WAITING",
        Approved = "APPROVED",
    }
);
