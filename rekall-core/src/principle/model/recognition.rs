use rekall_store::principle_set;

use crate::principle::rule::recognition_rules::lines_of;

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Recognition {
    pub file_patterns: Vec<String>,
    pub package_names: Vec<String>,
}

impl Recognition {
    pub fn of(set: &principle_set::Model) -> Self {
        Self { file_patterns: lines_of(set.file_patterns.as_deref()), package_names: lines_of(set.package_names.as_deref()) }
    }
}
