use rekall_kernel::Id;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub(in crate::principle) struct SetPrinciple {
    pub set_id: Id,
    pub principle_id: Id,
}
