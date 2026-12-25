use std::collections::BTreeMap;

use rekall_kernel::Id;
use rekall_store::{principle, principle_set, principle_topic};

use crate::principle::model::followed_choice::FollowedChoice;
use crate::principle::model::principle_owner::PrincipleOwner;
use crate::principle::model::set_principle::SetPrinciple;

#[derive(Clone, Debug)]
pub(in crate::principle) struct LibrarySnapshot {
    pub topics: Vec<principle_topic::Model>,
    pub sets: Vec<principle_set::Model>,
    pub shared: BTreeMap<Id, Vec<principle::Model>>,
    pub own: Vec<principle::Model>,
    pub choice: FollowedChoice,
}

impl LibrarySnapshot {
    pub fn held_by(&self, owner: PrincipleOwner) -> &[principle::Model] {
        match owner {
            PrincipleOwner::Set(set_id) => self.shared.get(&set_id).map(Vec::as_slice).unwrap_or_default(),
            PrincipleOwner::Project(_) => &self.own,
        }
    }

    pub fn shared_principles(&self) -> impl Iterator<Item = SetPrinciple> + '_ {
        self.shared.iter().flat_map(|(set_id, held)| held.iter().map(|principle| SetPrinciple { set_id: *set_id, principle_id: principle.id }))
    }
}
