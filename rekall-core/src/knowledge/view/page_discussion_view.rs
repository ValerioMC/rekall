use serde::Serialize;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct PageDiscussionView {
    pub title: String,
    pub area: String,
    pub markdown: String,
    pub revision: String,
}
