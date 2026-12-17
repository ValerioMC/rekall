//! The task's mockup review status, telling a session whether to wait for approval or build from approved files.

use rekall_store::MockupReviewState;

use crate::preview::MockupReviewView;

use super::super::model::context_renderer::ContextRenderer;

impl ContextRenderer {
    pub fn render_mockup(&self, mockup: Option<&MockupReviewView>) -> String {
        let Some(mockup) = mockup else {
            return String::new();
        };
        match mockup.state {
            MockupReviewState::Waiting => format!(
                "\n<mockup state=\"waiting\" revision=\"{}\">\n\
                 A mockup is waiting for approval in the browser. Publish or republish it, apply review comments to the \
                 draft and publish again, and do not claim until the user presses OK.\n\
                 </mockup>\n",
                mockup.revision
            ),
            MockupReviewState::Approved => match mockup.approved_path.as_deref() {
                Some(path) => format!(
                    "\n<mockup state=\"approved\" revision=\"{}\" approved-path=\"{path}\">\n\
                     The mockup was approved in the browser. Build to match the approved files at `{path}`.\n\
                     </mockup>\n",
                    mockup.revision
                ),
                None => format!(
                    "\n<mockup state=\"approved\" revision=\"{}\">\n\
                     The mockup was approved in the browser.\n\
                     </mockup>\n",
                    mockup.revision
                ),
            },
        }
    }
}
