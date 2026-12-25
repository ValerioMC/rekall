use rekall_kernel::Id;
use serde::Deserialize;

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PrincipleTopicDeletionQuery {
    pub move_to: Option<Id>,
}
