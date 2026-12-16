use rekall_console::preview::StartPreviewCommand;
use serde::Deserialize;

use crate::shared::extract::Validator;
use crate::shared::ApiResult;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartPreviewRequest {
    pub target_url: Option<String>,
}

impl StartPreviewRequest {
    pub fn into_command(self) -> ApiResult<StartPreviewCommand> {
        Validator::new().not_blank("targetUrl", self.target_url.as_deref()).finish()?;
        Ok(StartPreviewCommand {
            target_url: self.target_url.expect("Validator::not_blank ensures target_url is Some"),
        })
    }
}
