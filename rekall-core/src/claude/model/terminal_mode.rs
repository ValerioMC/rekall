use rekall_diagram::DiagramKind;
use rekall_kernel::Id;

use crate::claude::{PrincipleSeed, SessionProvider, session_command_prompt};
use crate::claude::model::rewrite_style::RewriteStyle;
use crate::knowledge::PageDiscussionTarget;

/// Longest request a generate line carries; the rest is cut so the line stays one prompt.
pub const REQUEST_MAX_CHARACTERS: usize = 2000;

/// What a terminal is opened to do, which decides the `/rk` line typed into it first. `Work`
/// loads the task and works it. `Plan` lets the session choose a checklist or a routed flow.
/// `Replan` redesigns draft and open steps around the optional `message`. `Revise` has it
/// evaluate the pending entries of the task's thread; `Refine` has it go through the task with the person and only record what is settled;
/// `Discuss` has it talk the task over as the person leads, writing only what they agree and executing nothing; `Generate` has it draw `request`
/// as Mermaid sheets of the `kinds` asked for; `Explain` has it write a walkthrough of `request`;
/// `ReconcileDiagram` has it bring the stored diagram `diagram_id` back in line with the code;
/// `AskStep` has it answer `question` about walkthrough step `step` (`s#n`) of diagram `diagram_id`;
/// `Inventory` has it record the project's dependencies; `Assess` has it judge whether `advisory`
/// really reaches the project, `AssessAll` every advisory not judged yet; `Autoconfigure` has it
/// learn from the project's repository how to contribute and store that as the project's sections;
/// `Consolidate` has it propose how to restructure what the project already says; `Blueprint` has
/// it propose a blueprint written from the repository and the knowledge base;
/// `Enrich` has it propose what the task, or its `step`, adds to the knowledge base; `Harvest` has it
/// build that base from the project's executed tasks;
/// `ScanComponents` has it read the project's folder and record each part of it as a component;
/// `Merge` has it bring the project's branch into the task's branch and resolve the conflicts;
/// `MergePullRequest` does the same for a task whose pull request conflicts with `base`, then
/// pushes the branch;
/// `Rewrite` has it replace the task's description, correcting its wording or restructuring it;
/// `DiscussPage` has it talk one knowledge page, or one waiting page proposal, over with the person on a project alone;
/// `DiscussKnowledge` has it talk the project's whole knowledge base over, proposing only what they agree.
/// `Work` and `Revise` can work steps across session boundaries.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub enum TerminalMode {
    #[default]
    Work,
    ResumeQuota,
    Plan,
    Replan { message: Option<String> },
    Revise,
    Refine,
    Discuss,
    Generate { request: String, kinds: Vec<DiagramKind> },
    Explain { request: String },
    ReconcileDiagram { diagram_id: Id },
    AskStep { diagram_id: Id, step: String, question: String },
    Inventory,
    Assess { advisory: String },
    AssessAll,
    Autoconfigure,
    Consolidate,
    Blueprint,
    Enrich { step: Option<i32> },
    Harvest,
    ScanComponents,
    Merge,
    MergePullRequest { base: String },
    Rewrite { style: RewriteStyle },
    DiscussPage { target: PageDiscussionTarget },
    DiscussKnowledge,
    DiscussPrinciple { seed: PrincipleSeed },
}

impl TerminalMode {
    /// The line the session opens on, for what `anchors` name.
    pub fn first_line(&self, anchors: &str) -> String {
        match self {
            TerminalMode::Work | TerminalMode::ResumeQuota => format!("/rk {anchors}"),
            TerminalMode::Plan => format!("/rk {anchors} plan"),
            TerminalMode::Replan { message: None } => format!("/rk {anchors} replan"),
            TerminalMode::Replan { message: Some(message) } => format!("/rk {anchors} replan \"{}\"", one_line(message)),
            TerminalMode::Revise => format!("/rk {anchors} revise"),
            TerminalMode::Refine => format!("/rk {anchors} refine"),
            TerminalMode::Discuss => format!("/rk {anchors} discuss"),
            TerminalMode::Generate { request, kinds } => {
                format!("/rk {anchors} generate{} \"{}\"", kinds_term(kinds), one_line(request))
            }
            TerminalMode::Explain { request } => format!("/rk {anchors} explain \"{}\"", one_line(request)),
            TerminalMode::ReconcileDiagram { diagram_id } => format!("/rk {anchors} reconcile diagram:{diagram_id}"),
            TerminalMode::AskStep { diagram_id, step, question } => {
                format!("/rk {anchors} ask diagram:{diagram_id} at:{} \"{}\"", step.split_whitespace().collect::<String>(), one_line(question))
            }
            TerminalMode::Inventory => format!("/rk {anchors} inventory"),
            TerminalMode::Assess { advisory } => format!("/rk {anchors} assess advisory:{advisory}"),
            TerminalMode::AssessAll => format!("/rk {anchors} assess"),
            TerminalMode::Autoconfigure => format!("/rk {anchors} autoconfigure"),
            TerminalMode::Consolidate => format!("/rk {anchors} consolidate"),
            TerminalMode::Blueprint => format!("/rk {anchors} blueprint"),
            TerminalMode::Enrich { step: None } => format!("/rk {anchors} enrich"),
            TerminalMode::Enrich { step: Some(step) } => format!("/rk {anchors} step:{step} enrich"),
            TerminalMode::Harvest => format!("/rk {anchors} harvest"),
            TerminalMode::ScanComponents => format!("/rk {anchors} components"),
            TerminalMode::Merge => format!("/rk {anchors} merge"),
            TerminalMode::MergePullRequest { base } => format!("/rk {anchors} merge pull-request base:{}", base.split_whitespace().collect::<String>()),
            TerminalMode::Rewrite { style } => format!("/rk {anchors} rewrite {}", style.term()),
            TerminalMode::DiscussPage { target } => format!("/rk {anchors} discuss {}", discussion_term(*target)),
            TerminalMode::DiscussKnowledge => format!("/rk {anchors} discuss knowledge"),
            TerminalMode::DiscussPrinciple { seed } => format!("/rk {anchors} discuss principle{}", principle_terms(seed)),
        }
    }

    pub fn bootstrap(&self, provider: SessionProvider, anchors: &str) -> String {
        let line = self.first_line(anchors);
        if *self == Self::ResumeQuota {
            let workflow = match provider {
                SessionProvider::Claude => "/rk",
                SessionProvider::Codex => "$rekall",
                SessionProvider::Antigravity => "/rekall",
            };
            return format!("Use {workflow} with this exact argument line:\n{anchors}\n\nQuota interrupted the previous session. Inspect the unfinished work, working copy, and recorded progress before continuing.");
        }
        session_command_prompt(provider, &line)
    }

    /// Whether the work is the project's as a whole: a diagram, its inventory, an assessment, its
    /// configuration, its pages or its knowledge, the only work a terminal on a project alone has.
    pub fn works_on_a_project(&self) -> bool {
        matches!(
            self,
            TerminalMode::Generate { .. } | TerminalMode::Explain { .. } | TerminalMode::ReconcileDiagram { .. } | TerminalMode::AskStep { .. } | TerminalMode::Inventory | TerminalMode::Assess { .. } | TerminalMode::AssessAll | TerminalMode::Autoconfigure | TerminalMode::Consolidate | TerminalMode::Blueprint | TerminalMode::Harvest | TerminalMode::ScanComponents | TerminalMode::DiscussPage { .. } | TerminalMode::DiscussKnowledge | TerminalMode::DiscussPrinciple { .. }
        )
    }

    pub fn follows_steps(&self) -> bool {
        matches!(self, TerminalMode::Work | TerminalMode::ResumeQuota | TerminalMode::Revise)
    }

    pub fn marks_running_in_terminal(&self) -> bool {
        !self.is_project_discussion() && !matches!(self, TerminalMode::Discuss | TerminalMode::Refine | TerminalMode::Enrich { .. } | TerminalMode::AskStep { .. })
    }

    pub fn is_project_discussion(&self) -> bool {
        matches!(self, TerminalMode::DiscussPage { .. } | TerminalMode::DiscussKnowledge | TerminalMode::DiscussPrinciple { .. })
    }

    pub fn page_discussion(&self) -> Option<PageDiscussionTarget> {
        match self {
            TerminalMode::DiscussPage { target } => Some(*target),
            _ => None,
        }
    }

    pub fn principle_seed(&self) -> Option<PrincipleSeed> {
        match self {
            TerminalMode::DiscussPrinciple { seed } => Some(seed.clone()),
            _ => None,
        }
    }
}

/// `page:<uuid>` or `change:<uuid>`, the way `discussing.md` names the subject.
fn discussion_term(target: PageDiscussionTarget) -> String {
    match target {
        PageDiscussionTarget::Page { id } => format!("page:{id}"),
        PageDiscussionTarget::Change { id } => format!("change:{id}"),
    }
}

fn principle_terms(seed: &PrincipleSeed) -> String {
    [("language", &seed.language), ("framework", &seed.framework), ("topic", &seed.topic), ("idea", &seed.idea)]
        .into_iter()
        .filter_map(|(term, value)| value.as_deref().map(|value| format!(" {term}:\"{}\"", one_line(value))))
        .collect()
}

/// ` kinds:sequence,state`, or nothing when the session is left to choose.
fn kinds_term(kinds: &[DiagramKind]) -> String {
    if kinds.is_empty() {
        return String::new();
    }
    let names: Vec<&str> = kinds.iter().map(|kind| kind.name()).collect();
    format!(" kinds:{}", names.join(","))
}

/// The request as one quoted prompt line: whitespace collapsed, so a newline cannot submit it
/// early, and double quotes turned single, so it cannot close its own quoting.
fn one_line(request: &str) -> String {
    let collapsed = request.split_whitespace().collect::<Vec<_>>().join(" ").replace('"', "'");
    collapsed.chars().take(REQUEST_MAX_CHARACTERS).collect()
}

impl std::fmt::Display for TerminalMode {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(match self {
            TerminalMode::Work | TerminalMode::ResumeQuota => "WORK",
            TerminalMode::Plan => "PLAN",
            TerminalMode::Replan { .. } => "REPLAN",
            TerminalMode::Revise => "REVISE",
            TerminalMode::Refine => "REFINE",
            TerminalMode::Discuss => "DISCUSS",
            TerminalMode::Generate { .. } => "GENERATE",
            TerminalMode::Explain { .. } => "EXPLAIN",
            TerminalMode::ReconcileDiagram { .. } => "RECONCILE_DIAGRAM",
            TerminalMode::AskStep { .. } => "ASK_STEP",
            TerminalMode::Inventory => "INVENTORY",
            TerminalMode::Assess { .. } => "ASSESS",
            TerminalMode::AssessAll => "ASSESS_ALL",
            TerminalMode::Autoconfigure => "AUTOCONFIGURE",
            TerminalMode::Consolidate => "CONSOLIDATE",
            TerminalMode::Blueprint => "BLUEPRINT",
            TerminalMode::Enrich { .. } => "ENRICH",
            TerminalMode::Harvest => "HARVEST",
            TerminalMode::ScanComponents => "SCAN_COMPONENTS",
            TerminalMode::Merge | TerminalMode::MergePullRequest { .. } => "MERGE",
            TerminalMode::Rewrite { style: RewriteStyle::Fix } => "REWRITE_FIX",
            TerminalMode::Rewrite { style: RewriteStyle::Restructure } => "REWRITE_RESTRUCTURE",
            TerminalMode::DiscussPage { .. } => "DISCUSS_PAGE",
            TerminalMode::DiscussKnowledge => "DISCUSS_KNOWLEDGE",
            TerminalMode::DiscussPrinciple { .. } => "DISCUSS_PRINCIPLE",
        })
    }
}

impl serde::Serialize for TerminalMode {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/claude/model/terminal_mode_tests.rs"]
mod tests;
