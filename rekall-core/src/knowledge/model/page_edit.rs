use rekall_store::KnowledgeAction;

/// What a writer asks of one page, named by its title. A field left out keeps what the page has.
#[derive(Clone, Debug)]
pub struct PageEdit {
    pub action: KnowledgeAction,
    pub title: Option<String>,
    pub new_title: Option<String>,
    pub area: Option<String>,
    pub body: Option<String>,
}
