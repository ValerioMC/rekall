use rekall_kernel::Id;

#[derive(Clone, Debug, Default)]
pub struct PrincipleImportCommand {
    pub file: String,
    pub overwrite_ids: Vec<Id>,
}
