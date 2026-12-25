use rekall_kernel::Id;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(in crate::principle) enum PrincipleOwner {
    Set(Id),
    Project(Id),
}
