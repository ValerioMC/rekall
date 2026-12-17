use std::path::PathBuf;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PreviewPaths {
    pub draft: PathBuf,
    pub shared: PathBuf,
}
