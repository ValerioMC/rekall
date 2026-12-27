use crate::principle::PrincipleGroupView;

pub(in crate::step) struct NamedAddition {
    pub groups: Vec<PrincipleGroupView>,
    pub changed: bool,
}
