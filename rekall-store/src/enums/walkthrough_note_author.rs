use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

string_enum!(WalkthroughNoteAuthor { Person = "PERSON", Session = "SESSION" });
