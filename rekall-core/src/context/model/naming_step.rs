use std::collections::HashSet;

use rekall_kernel::Id;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NamingStep {
    pub number: usize,
    pub title: String,
    pub named: HashSet<Id>,
}
