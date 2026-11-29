#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SourceCommitView {
    pub commit_hash: String,
    pub subject: String,
    pub step_number: Option<i32>,
}
