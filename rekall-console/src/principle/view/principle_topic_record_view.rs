use rekall_kernel::Id;
use rekall_store::principle_topic;
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleTopicRecordView {
    pub id: Id,
    pub name: String,
    pub hint: Option<String>,
    pub position: i32,
}

impl PrincipleTopicRecordView {
    pub fn of(topic: principle_topic::Model) -> Self {
        Self { id: topic.id, name: topic.name, hint: topic.hint, position: topic.position }
    }
}
