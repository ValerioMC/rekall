use std::collections::HashSet;

use rekall_kernel::Id;
use rekall_store::principle_set;

use crate::context::NamedBy;

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NamedPrinciples {
    pub named: HashSet<Id>,
    pub sets: Vec<principle_set::Model>,
    pub by: NamedBy,
}
