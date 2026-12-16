use rekall_console::preview::SubmitPreviewCommentCommand;
use rekall_core::preview::{PreviewElementContext, PreviewRect};
use serde::Deserialize;

use crate::shared::extract::Validator;
use crate::shared::ApiResult;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewRectRequest {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewElementRequest {
    pub selector: Option<String>,
    pub tag: Option<String>,
    pub text: Option<String>,
    pub page_url: Option<String>,
    pub component_hint: Option<String>,
    pub outer_html_snippet: Option<String>,
    pub rect: Option<PreviewRectRequest>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewCommentRequest {
    pub comment: Option<String>,
    pub element: Option<PreviewElementRequest>,
}

impl PreviewCommentRequest {
    pub fn into_command(self) -> ApiResult<SubmitPreviewCommentCommand> {
        let selector = self.element.as_ref().and_then(|el| el.selector.as_deref());
        Validator::new()
            .not_blank("comment", self.comment.as_deref())
            .not_null("element", &self.element)
            .not_blank("element.selector", selector)
            .finish()?;

        let el = self.element.expect("Validator::not_null ensures element is Some");
        Ok(SubmitPreviewCommentCommand {
            comment: self.comment.expect("Validator::not_blank ensures comment is Some"),
            element: PreviewElementContext {
                selector: el.selector.expect("Validator::not_blank ensures selector is Some"),
                tag: el.tag.unwrap_or_default(),
                text: el.text,
                page_url: el.page_url.unwrap_or_default(),
                component_hint: el.component_hint,
                outer_html_snippet: el.outer_html_snippet,
                rect: el.rect.map(|r| PreviewRect {
                    x: r.x,
                    y: r.y,
                    width: r.width,
                    height: r.height,
                }),
            },
        })
    }
}
