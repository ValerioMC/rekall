use crate::context::SessionPurpose;
use crate::principle::PrincipleGroupView;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CarriedPrinciples {
    Whole(Vec<PrincipleGroupView>),
    Counted(usize),
}

impl CarriedPrinciples {
    pub(in crate::context) fn to(purpose: SessionPurpose, groups: Vec<PrincipleGroupView>) -> Self {
        match purpose {
            SessionPurpose::Everything | SessionPurpose::Work => Self::Whole(groups),
            SessionPurpose::NoCode => Self::Counted(count_of(&groups)),
        }
    }
}

impl Default for CarriedPrinciples {
    fn default() -> Self {
        Self::Whole(Vec::new())
    }
}

pub(in crate::context) fn count_of(groups: &[PrincipleGroupView]) -> usize {
    groups.iter().map(|group| group.principles.len()).sum()
}
