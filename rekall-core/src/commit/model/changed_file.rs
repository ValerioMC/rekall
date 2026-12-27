#[derive(Clone, Debug, PartialEq, Eq)]
pub(in crate::commit) struct ChangedFile {
    pub path: String,
    pub text: Option<String>,
}
