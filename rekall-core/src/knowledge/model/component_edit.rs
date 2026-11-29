use rekall_store::KnowledgeAction;

/// What a writer asks of one component, named by its name. A field left out keeps what the
/// component has.
#[derive(Clone, Debug)]
pub struct ComponentEdit {
    pub action: KnowledgeAction,
    pub name: Option<String>,
    pub folder: Option<String>,
    pub summary: Option<String>,
    pub description: Option<String>,
}
