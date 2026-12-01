use rekall_kernel::Id;
use serde::Serialize;

/// What a person can do with a restructure's applied change. `also_reverts` names the later changes
/// of the run on the same record that go back with it; `refusal` is why it cannot be done now.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrialView {
    pub also_reverts: Vec<Id>,
    pub edited_since: bool,
    pub refusal: Option<String>,
}
