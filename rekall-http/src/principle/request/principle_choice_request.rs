use rekall_console::principle::PrincipleChoiceCommand;
use rekall_kernel::Id;
use serde::Deserialize;

/// The whole of a project's choice; a list left out means none.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PrincipleChoiceRequest {
    pub set_ids: Vec<Id>,
    pub principle_ids: Vec<Id>,
    pub left_out_ids: Vec<Id>,
}

impl From<PrincipleChoiceRequest> for PrincipleChoiceCommand {
    fn from(request: PrincipleChoiceRequest) -> Self {
        Self { set_ids: request.set_ids, principle_ids: request.principle_ids, left_out_ids: request.left_out_ids }
    }
}
