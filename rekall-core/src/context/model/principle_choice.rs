use crate::context::NamedPrinciples;
use crate::principle::{with_languages, PrincipleGroupView, PrincipleOrigin, Recognition};

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PrincipleChoice {
    pub groups: Vec<PrincipleGroupView>,
    pub names: NamedPrinciples,
}

impl PrincipleChoice {
    pub fn loaded(&self) -> Vec<&PrincipleGroupView> {
        self.split().0
    }

    pub fn not_loaded(&self) -> Vec<&PrincipleGroupView> {
        self.split().1
    }

    pub fn recognition_of(&self, origin: &PrincipleOrigin) -> Recognition {
        let PrincipleOrigin::Set { id, .. } = origin else {
            return Recognition::default();
        };
        self.names.sets.iter().find(|set| set.id == *id).map(Recognition::of).unwrap_or_default()
    }

    fn split(&self) -> (Vec<&PrincipleGroupView>, Vec<&PrincipleGroupView>) {
        let loaded = with_languages(&self.names.sets, &self.names.named);
        self.groups.iter().partition(|group| match &group.origin {
            PrincipleOrigin::Set { id, general, .. } => *general || loaded.contains(id),
            PrincipleOrigin::Project => true,
        })
    }
}
