#[derive(Clone, Debug, PartialEq, Eq)]
pub(in crate::commit) struct UnloadedSet {
    pub label: String,
    pub files: Vec<String>,
}
