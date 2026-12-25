use rekall_store::principle_topic;
use serde::Serialize;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleTopicView {
    pub name: String,
    pub hint: Option<String>,
}

impl PrincipleTopicView {
    pub fn of(topic: &principle_topic::Model) -> Self {
        Self { name: topic.name.clone(), hint: topic.hint.clone() }
    }
}
