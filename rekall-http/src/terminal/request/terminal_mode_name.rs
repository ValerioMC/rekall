use serde::Deserialize;

/// The mode's name as the console sends it; a generate request and its kinds travel beside it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum TerminalModeName {
    Work,
    #[serde(alias = "PLAN_FLOW")]
    Plan,
    Replan,
    Revise,
    Refine,
    Discuss,
    Generate,
    Explain,
    #[serde(rename = "RECONCILE_DIAGRAM")]
    ReconcileDiagram,
    #[serde(rename = "ASK_STEP")]
    AskStep,
    Inventory,
    Assess,
    #[serde(rename = "ASSESS_ALL")]
    AssessAll,
    Autoconfigure,
    Consolidate,
    Blueprint,
    Enrich,
    Harvest,
    #[serde(rename = "SCAN_COMPONENTS")]
    ScanComponents,
    #[serde(rename = "REWRITE_FIX")]
    RewriteFix,
    #[serde(rename = "REWRITE_RESTRUCTURE")]
    RewriteRestructure,
    #[serde(rename = "DISCUSS_PAGE")]
    DiscussPage,
    #[serde(rename = "DISCUSS_KNOWLEDGE")]
    DiscussKnowledge,
    #[serde(rename = "DISCUSS_PRINCIPLE")]
    DiscussPrinciple,
}
