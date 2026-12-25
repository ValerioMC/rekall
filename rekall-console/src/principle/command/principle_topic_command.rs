/// A topic to create or to change; on a change a field left out is kept.
#[derive(Clone, Debug, Default)]
pub struct PrincipleTopicCommand {
    pub name: Option<String>,
    pub hint: Option<String>,
}
