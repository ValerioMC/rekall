use rekall_store::KnowledgeAction;

/// What a writer asks of the project's blueprint, which can only be rewritten.
#[derive(Clone, Debug)]
pub struct BlueprintEdit {
    pub action: KnowledgeAction,
    pub body: Option<String>,
}
