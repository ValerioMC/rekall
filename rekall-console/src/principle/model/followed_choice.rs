use std::collections::BTreeSet;

use rekall_kernel::Id;

use crate::principle::model::set_principle::SetPrinciple;
use crate::principle::PrincipleChoiceCommand;

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(in crate::principle) struct FollowedChoice {
    pub whole: BTreeSet<Id>,
    pub picked: BTreeSet<SetPrinciple>,
    pub left_out: BTreeSet<SetPrinciple>,
}

impl FollowedChoice {
    pub fn follows(&self, principle: &SetPrinciple) -> bool {
        self.picked.contains(principle) || (self.whole.contains(&principle.set_id) && !self.left_out.contains(principle))
    }
}

impl From<FollowedChoice> for PrincipleChoiceCommand {
    fn from(choice: FollowedChoice) -> Self {
        Self {
            set_ids: choice.whole.into_iter().collect(),
            principle_ids: choice.picked.into_iter().map(|principle| principle.principle_id).collect(),
            left_out_ids: choice.left_out.into_iter().map(|principle| principle.principle_id).collect(),
        }
    }
}
