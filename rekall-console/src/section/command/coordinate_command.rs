use rekall_kernel::Id;

/// A "Where to find it" entry to create or edit. On an edit, a field left out keeps what the entry
/// has, and a blank environment, note or connection clears it.
#[derive(Clone, Debug, Default)]
pub struct CoordinateCommand {
    pub section_id: Option<String>,
    pub name: Option<String>,
    pub address: Option<String>,
    pub environment: Option<String>,
    pub note: Option<String>,
    pub project_connection_id: Option<String>,
    /// The task an accepted change or a restore says added the entry; read on a create only.
    pub source_task_id: Option<Id>,
}
