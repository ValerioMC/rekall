use rekall_console::principle::PrincipleImportCommand;
use rekall_kernel::Id;
use serde::Deserialize;

use crate::shared::error::{ApiError, ApiResult};
use crate::shared::extract::present;

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PrincipleImportRequest {
    pub file: Option<String>,
    pub overwrite_ids: Vec<Id>,
}

impl TryFrom<PrincipleImportRequest> for PrincipleImportCommand {
    type Error = ApiError;

    fn try_from(request: PrincipleImportRequest) -> ApiResult<Self> {
        Ok(Self { file: present("file", request.file)?, overwrite_ids: request.overwrite_ids })
    }
}
