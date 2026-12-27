use crate::context::{NamedPrinciples, PrincipleChoice, SessionPurpose};
use crate::principle::PrincipleGroupView;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CarriedPrinciples {
    Whole(Vec<PrincipleGroupView>),
    Chosen(PrincipleChoice),
    Counted(usize),
}

impl CarriedPrinciples {
    pub(in crate::context) fn to(purpose: SessionPurpose, groups: Vec<PrincipleGroupView>) -> Self {
        match purpose {
            SessionPurpose::Everything | SessionPurpose::Work => Self::Whole(groups),
            SessionPurpose::NoCode => Self::Counted(count_of(&groups)),
        }
    }

    pub(in crate::context) fn narrow(&mut self, names: &NamedPrinciples) {
        match self {
            Self::Whole(groups) => {
                *self = Self::Chosen(PrincipleChoice { groups: std::mem::take(groups), names: names.clone() });
            }
            Self::Chosen(choice) => choice.names.named.extend(&names.named),
            Self::Counted(_) => {}
        }
    }
}

impl Default for CarriedPrinciples {
    fn default() -> Self {
        Self::Whole(Vec::new())
    }
}

pub(in crate::context) fn count_of<'a>(groups: impl IntoIterator<Item = &'a PrincipleGroupView>) -> usize {
    groups.into_iter().map(|group| group.principles.len()).sum()
}
