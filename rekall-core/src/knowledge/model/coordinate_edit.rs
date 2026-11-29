use rekall_store::KnowledgeAction;

/// What a writer asks of one Where to find it entry, named by its name and environment. A field
/// left out keeps what the entry has; a blank note or connection clears it.
#[derive(Clone, Debug)]
pub struct CoordinateEdit {
    pub action: KnowledgeAction,
    pub name: Option<String>,
    pub environment: Option<String>,
    pub page: Option<String>,
    pub address: Option<String>,
    pub note: Option<String>,
    /// The label of one of the project's connections.
    pub connection: Option<String>,
}
