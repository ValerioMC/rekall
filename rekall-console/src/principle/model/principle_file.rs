use serde::{Deserialize, Serialize};

use crate::principle::{PrincipleFileOwn, PrincipleFileProject, PrincipleFileSource, PrincipleFileTopic};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct PrincipleFile {
    pub format: String,
    pub version: u32,
    pub project: PrincipleFileProject,
    pub topics: Vec<PrincipleFileTopic>,
    pub sources: Vec<PrincipleFileSource>,
    pub own: Vec<PrincipleFileOwn>,
}

impl PrincipleFile {
    pub const FORMAT: &'static str = "rekall-principles";
    pub const VERSION: u32 = 1;
}
