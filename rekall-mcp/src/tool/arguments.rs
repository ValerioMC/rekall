use serde_json::Value;

use crate::protocol::json_rpc_text;
use crate::protocol::ToolError;

/// A tool's arguments, read leniently: a number or boolean where text is expected reads as its text.
pub struct Arguments<'a> {
    node: Option<&'a Value>,
}

impl<'a> Arguments<'a> {
    pub fn of(node: Option<&'a Value>) -> Self {
        Self { node }
    }

    /// Present, not null and not blank, or a `ToolError::Illegal` naming the argument.
    pub fn required_string(&self, name: &str) -> Result<String, ToolError> {
        match self.text(name) {
            Some(value) if !rekall_kernel::jstr::is_blank(&value) => Ok(value),
            _ => Err(ToolError::Illegal(format!("'{name}' is required"))),
        }
    }

    /// Absent, null and blank all read as absent.
    pub fn optional_string(&self, name: &str) -> Option<String> {
        self.text(name).filter(|value| !rekall_kernel::jstr::is_blank(value))
    }

    /// True only for `true` or `"true"`, any case; absent, null and anything else read as false.
    pub fn flag(&self, name: &str) -> bool {
        self.text(name).is_some_and(|value| rekall_kernel::jstr::strip(&value).eq_ignore_ascii_case("true"))
    }

    /// The argument as it arrived, for one that is a JSON document rather than text. Null reads as absent.
    pub fn value(&self, name: &str) -> Option<&'a Value> {
        self.node.and_then(|node| node.get(name)).filter(|value| !value.is_null())
    }

    pub fn optional_names(&self, name: &str) -> Result<Option<Vec<String>>, ToolError> {
        let names = match self.value(name) {
            None => return Ok(None),
            Some(Value::String(text)) => serde_json::from_str(text),
            Some(array) => serde_json::from_value(array.clone()),
        };
        names.map(Some).map_err(|_| ToolError::Illegal(format!("'{name}' is a list of names, such as [\"Rust\", \"Rust/Axum\"]")))
    }

    fn text(&self, name: &str) -> Option<String> {
        json_rpc_text(self.node, name)
    }
}

#[cfg(test)]
#[path = "../../tests/unit/tool/arguments_tests.rs"]
mod tests;
