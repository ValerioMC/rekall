use sea_orm::FromJsonQueryResult;
use serde::{Deserialize, Serialize};

use super::{BlueprintSnapshot, ComponentSnapshot, PageVersion};

/// One earlier state of a record, stored as JSON in a text column.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, FromJsonQueryResult)]
#[serde(tag = "subject", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum VersionSnapshot {
    Page(PageVersion),
    Component(ComponentSnapshot),
    Blueprint(BlueprintSnapshot),
}
