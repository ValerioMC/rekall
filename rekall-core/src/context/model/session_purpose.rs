#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum SessionPurpose {
    #[default]
    Everything,
    Work,
    NoCode,
}

impl SessionPurpose {
    pub fn of_mode(mode: Option<&str>) -> Self {
        match mode {
            Some("work" | "start" | "done") => Self::Work,
            Some(
                "generate" | "explain" | "reconcile" | "ask" | "inventory" | "assess" | "autoconfigure" | "consolidate"
                | "blueprint" | "components" | "enrich" | "harvest" | "wrapup" | "note" | "section" | "refine" | "discuss"
                | "rewrite",
            ) => Self::NoCode,
            _ => Self::Everything,
        }
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/context/model/session_purpose_tests.rs"]
mod tests;
