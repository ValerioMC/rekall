use sea_orm::FromJsonQueryResult;
use serde::{Deserialize, Serialize};

use super::{BlueprintSnapshot, ComponentSnapshot, CoordinateSnapshot, PageSnapshot};

/// One record of the knowledge base as a change holds it, stored as JSON in a text column.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, FromJsonQueryResult)]
#[serde(tag = "subject", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum KnowledgeSnapshot {
    Page(PageSnapshot),
    Coordinate(CoordinateSnapshot),
    Blueprint(BlueprintSnapshot),
    Component(ComponentSnapshot),
}
