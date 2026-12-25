#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct PrincipleSeed {
    pub language: Option<String>,
    pub framework: Option<String>,
    pub topic: Option<String>,
    pub idea: Option<String>,
}
