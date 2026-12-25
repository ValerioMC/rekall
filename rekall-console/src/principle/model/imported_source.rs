use rekall_kernel::Id;

use crate::principle::model::set_principle::SetPrinciple;
use crate::principle::PrincipleFileUse;

#[derive(Clone, Debug, PartialEq, Eq)]
pub(in crate::principle) struct ImportedSource {
    pub set_id: Id,
    pub usage: PrincipleFileUse,
    pub applied: Vec<SetPrinciple>,
    pub left_out: Vec<SetPrinciple>,
}

impl ImportedSource {
    pub fn new(set_id: Id, usage: PrincipleFileUse) -> Self {
        Self { set_id, usage, applied: Vec::new(), left_out: Vec::new() }
    }

    pub fn take(&mut self, principle_id: Id, left_out: bool) {
        let principle = SetPrinciple { set_id: self.set_id, principle_id };
        if left_out {
            self.left_out.push(principle);
        } else {
            self.applied.push(principle);
        }
    }
}
