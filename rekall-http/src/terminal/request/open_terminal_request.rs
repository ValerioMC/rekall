use rekall_console::terminal::OpenTerminalCommand;
use rekall_core::claude::{PrincipleSeed, RewriteStyle, SessionKind, SessionProvider, TerminalMode, TerminalTarget};
use rekall_core::knowledge::PageDiscussionTarget;
use rekall_core::vulnerability::rule::rules;
use rekall_core::diagram::QUESTION_MAX_CHARACTERS;
use rekall_diagram::{DiagramKind, StepReference};
use rekall_kernel::{jstr, Id, RekallError};
use serde::Deserialize;

use crate::terminal::{PrinciplePlaceRequest, TerminalModeName};

/// What the console sends to open a terminal. `model` and `effort` are optional; a
/// malformed or blank model, or an unknown effort, leaves the account default. A missing `mode` is
/// [`TerminalMode::Work`], and a missing `kind` is a terminal session.
/// `REPLAN` asks for the task's draft and open steps to be redesigned, with the `request` as what the plan missed when there is one; `REVISE` for the pending entries of the task's thread to be evaluated; `REFINE` for the task to be gone through with the person and its decisions recorded; `DISCUSS` for the task to be talked over, nothing executed; `GENERATE` and
/// `EXPLAIN` need a `request`, and `kinds` names the diagram types a generation draws;
/// `RECONCILE_DIAGRAM` needs the `diagramId` of the stored diagram to bring back in line with the code; `ASK_STEP`
/// needs that `diagramId`, the walkthrough `walkthroughStep` (`s#n`) and the question as `request`; `ASSESS`
/// needs the GHSA id of the `advisory` to judge, and `ASSESS_ALL` judges every one not judged yet;
/// `AUTOCONFIGURE` has a project's session learn how to contribute to it; `CONSOLIDATE` has it propose how to restructure what the project already says; `BLUEPRINT` has it propose the project's blueprint; `SCAN_COMPONENTS` has it record the project's components; `ENRICH` has a task's session propose what the task, or its `step` (its number on the checklist), adds to the knowledge base; `HARVEST` has a project's session build it from the executed tasks; `REWRITE_FIX` and
/// `REWRITE_RESTRUCTURE` have a task's session replace its description, whatever else the request carries; `DISCUSS_PAGE` has a project's
/// session talk over the knowledge page or waiting proposal its `discussion` names, and needs it; `DISCUSS_KNOWLEDGE` has it talk over the whole knowledge base.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct OpenTerminalRequest {
    pub provider: SessionProvider,
    pub skip_permissions: Option<bool>,
    pub model: Option<String>,
    pub effort: Option<String>,
    pub mode: Option<TerminalModeName>,
    pub kind: Option<SessionKind>,
    pub request: Option<String>,
    pub kinds: Option<Vec<String>>,
    pub advisory: Option<String>,
    pub step: Option<i32>,
    pub diagram_id: Option<String>,
    pub walkthrough_step: Option<String>,
    pub discussion: Option<PageDiscussionTarget>,
    pub principle: Option<PrinciplePlaceRequest>,
}

impl OpenTerminalRequest {
    /// The command to open a terminal on `target`, once the mode the request names is read.
    pub fn command(self, target: TerminalTarget) -> Result<OpenTerminalCommand, RekallError> {
        let mode = self.mode()?;
        Ok(OpenTerminalCommand {
            target,
            provider: self.provider,
            skip_permissions: self.skip_permissions.unwrap_or(false),
            model: self.model,
            effort: self.effort,
            mode,
            kind: self.kind.unwrap_or_default(),
        })
    }

    pub fn mode(&self) -> Result<TerminalMode, RekallError> {
        match self.mode {
            None | Some(TerminalModeName::Work) => Ok(TerminalMode::Work),
            Some(TerminalModeName::Plan) => Ok(TerminalMode::Plan),
            Some(TerminalModeName::Replan) => Ok(TerminalMode::Replan { message: given(&self.request) }),
            Some(TerminalModeName::Revise) => Ok(TerminalMode::Revise),
            Some(TerminalModeName::Refine) => Ok(TerminalMode::Refine),
            Some(TerminalModeName::Discuss) => Ok(TerminalMode::Discuss),
            Some(TerminalModeName::Generate) => Ok(TerminalMode::Generate { request: self.diagram_request()?, kinds: self.diagram_kinds()? }),
            Some(TerminalModeName::Explain) => Ok(TerminalMode::Explain { request: self.diagram_request()? }),
            Some(TerminalModeName::ReconcileDiagram) => Ok(TerminalMode::ReconcileDiagram { diagram_id: self.reconciled_diagram()? }),
            Some(TerminalModeName::AskStep) => Ok(TerminalMode::AskStep { diagram_id: self.reconciled_diagram()?, step: self.asked_step()?, question: self.step_question()? }),
            Some(TerminalModeName::Inventory) => Ok(TerminalMode::Inventory),
            Some(TerminalModeName::Assess) => Ok(TerminalMode::Assess { advisory: rules::ghsa_id(self.advisory.as_deref())? }),
            Some(TerminalModeName::AssessAll) => Ok(TerminalMode::AssessAll),
            Some(TerminalModeName::Autoconfigure) => Ok(TerminalMode::Autoconfigure),
            Some(TerminalModeName::Consolidate) => Ok(TerminalMode::Consolidate),
            Some(TerminalModeName::Blueprint) => Ok(TerminalMode::Blueprint),
            Some(TerminalModeName::Enrich) => Ok(TerminalMode::Enrich { step: self.enriched_step()? }),
            Some(TerminalModeName::Harvest) => Ok(TerminalMode::Harvest),
            Some(TerminalModeName::ScanComponents) => Ok(TerminalMode::ScanComponents),
            Some(TerminalModeName::RewriteFix) => Ok(TerminalMode::Rewrite { style: RewriteStyle::Fix }),
            Some(TerminalModeName::RewriteRestructure) => Ok(TerminalMode::Rewrite { style: RewriteStyle::Restructure }),
            Some(TerminalModeName::DiscussPage) => Ok(TerminalMode::DiscussPage { target: self.discussed_page()? }),
            Some(TerminalModeName::DiscussKnowledge) => Ok(TerminalMode::DiscussKnowledge),
            Some(TerminalModeName::DiscussPrinciple) => Ok(TerminalMode::DiscussPrinciple { seed: self.principle_seed()? }),
        }
    }

    fn principle_seed(&self) -> Result<PrincipleSeed, RekallError> {
        let place = self.principle.clone().unwrap_or_default();
        let seed = PrincipleSeed {
            language: given(&place.language),
            framework: given(&place.framework),
            topic: given(&place.topic),
            idea: given(&self.request),
        };
        if seed.framework.is_some() && seed.language.is_none() {
            return Err(RekallError::illegal("Say which language the framework belongs to: `principle.language`."));
        }
        Ok(seed)
    }

    fn enriched_step(&self) -> Result<Option<i32>, RekallError> {
        match self.step {
            Some(step) if step < 1 => Err(RekallError::illegal(format!("There is no step {step}: steps are numbered from 1."))),
            step => Ok(step),
        }
    }

    fn discussed_page(&self) -> Result<PageDiscussionTarget, RekallError> {
        self.discussion.ok_or_else(|| RekallError::illegal("Say which page or proposal to discuss: `discussion`."))
    }

    fn diagram_request(&self) -> Result<String, RekallError> {
        match self.request.as_deref().filter(|request| !jstr::is_blank(request)) {
            Some(request) => Ok(request.to_string()),
            None => Err(RekallError::illegal("Say what the diagram should show before generating it.")),
        }
    }

    fn reconciled_diagram(&self) -> Result<Id, RekallError> {
        let text = self.diagram_id.as_deref().filter(|id| !jstr::is_blank(id)).ok_or_else(|| RekallError::illegal("Say which diagram to reconcile: `diagramId`."))?;
        text.trim().parse::<Id>().map_err(|_| RekallError::illegal(format!("'{text}' is not a diagram id.")))
    }

    fn asked_step(&self) -> Result<String, RekallError> {
        let text = self.walkthrough_step.as_deref().filter(|step| !jstr::is_blank(step)).ok_or_else(|| RekallError::illegal("Say which step to ask about: `walkthroughStep`, like `#4` or `1#3`."))?;
        StepReference::parse(text.trim()).map_err(RekallError::illegal)?;
        Ok(text.trim().to_string())
    }

    fn step_question(&self) -> Result<String, RekallError> {
        let question = self.request.as_deref().filter(|request| !jstr::is_blank(request)).ok_or_else(|| RekallError::illegal("Say what to ask about the step: `request`."))?;
        let length = jstr::len(question.trim());
        if length > QUESTION_MAX_CHARACTERS {
            return Err(RekallError::illegal(format!("A question holds at most {QUESTION_MAX_CHARACTERS} characters; this one has {length}.")));
        }
        Ok(question.trim().to_string())
    }

    /// The types asked for, in order and without repeats.
    fn diagram_kinds(&self) -> Result<Vec<DiagramKind>, RekallError> {
        let mut kinds: Vec<DiagramKind> = Vec::new();
        for name in self.kinds.iter().flatten() {
            let kind = DiagramKind::of_name(name.trim()).ok_or_else(|| RekallError::illegal(format!("'{name}' is not a diagram type.")))?;
            if !kinds.contains(&kind) {
                kinds.push(kind);
            }
        }
        Ok(kinds)
    }
}

fn given(text: &Option<String>) -> Option<String> {
    text.as_deref().map(jstr::strip).filter(|text| !text.is_empty()).map(str::to_string)
}

#[cfg(test)]
#[path = "../../../tests/unit/terminal/request/open_terminal_request_tests.rs"]
mod tests;
