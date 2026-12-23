/// Where a written principle ended up, as it is named there.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum PrincipleWrittenHome {
    Set { name: String, created: bool },
    Project { anchor: String },
}
