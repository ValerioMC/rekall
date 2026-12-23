use rekall_kernel::Id;

/// Where a project takes a group of principles from.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum PrincipleOrigin {
    /// A shared set, adopted whole or only picked from.
    Set { id: Id, name: String, adopted: bool },
    /// The project itself: principles no other project sees.
    Project,
}
