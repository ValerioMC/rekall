use crate::context::NamingStep;

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub enum NamedBy {
    #[default]
    Task,
    Steps(Vec<NamingStep>),
}
