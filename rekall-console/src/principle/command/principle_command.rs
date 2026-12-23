/// A principle to create or to change; on a change a field left out is kept.
#[derive(Clone, Debug, Default)]
pub struct PrincipleCommand {
    pub title: Option<String>,
    pub body_markdown: Option<String>,
}
