use crate::principle::PrincipleGroupView;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LoadedPrinciples {
    pub task_anchor: String,
    pub step_number: Option<i32>,
    pub changed: bool,
    pub groups: Vec<PrincipleGroupView>,
}
