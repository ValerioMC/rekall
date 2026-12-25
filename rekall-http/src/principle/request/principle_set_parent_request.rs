use rekall_kernel::Id;
use serde::Deserialize;

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PrincipleSetParentRequest {
    pub parent_id: Option<Id>,
}
