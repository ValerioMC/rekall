/// Where a written principle ended up, as it is named there.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum PrincipleWrittenHome {
    General,
    Set { language: String, framework: Option<String>, new_language: bool, new_framework: bool },
    Project { anchor: String },
}
