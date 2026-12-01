use rekall_kernel::{jstr, RekallError, Result};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase", default, deny_unknown_fields)]
pub struct AntigravitySessionOptions {
    pub model: Option<String>,
    pub skip_permissions: bool,
}

impl AntigravitySessionOptions {
    pub fn new(skip_permissions: bool, model: Option<&str>) -> Result<Self> {
        Ok(Self {
            model: antigravity_choice(model, "model")?,
            skip_permissions,
        })
    }
}

fn antigravity_choice(value: Option<&str>, label: &str) -> Result<Option<String>> {
    let Some(value) = value.map(jstr::strip).filter(|value| !value.is_empty() && *value != "default") else {
        return Ok(None);
    };
    if value.len() <= 150
        && value.as_bytes()[0].is_ascii_alphanumeric()
        && value.bytes().all(|byte| byte.is_ascii_alphanumeric() || b"-_.:/".contains(&byte))
    {
        return Ok(Some(value.to_owned()));
    }
    Err(RekallError::illegal(format!("This Antigravity {label} is invalid.")))
}
