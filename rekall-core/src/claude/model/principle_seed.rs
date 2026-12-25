use serde::Serialize;

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrincipleSeed {
    pub language: Option<String>,
    pub framework: Option<String>,
    pub topic: Option<String>,
    pub idea: Option<String>,
}
