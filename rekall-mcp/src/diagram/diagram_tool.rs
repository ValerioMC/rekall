use async_trait::async_trait;
use rekall_kernel::Id;
use rekall_core::diagram::{DiagramService, DiagramTarget, GeneratedDiagram, GeneratedDiagramView};
use serde_json::{json, Value};

use crate::tool::{told, Anchor, AnchoredProject, AnchoredTask, Arguments, QUALIFY_WITH_PROJECT};
use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;

/// Stores the diagram a session generated for a project or a task. It writes a diagram whole, new
/// or in place of one it names, and never decides how it is drawn: that is the console's.
pub struct DiagramTool {
    diagrams: DiagramService,
}

impl DiagramTool {
    pub fn new(diagrams: DiagramService) -> Self {
        Self { diagrams }
    }
}

#[async_trait]
impl McpTool for DiagramTool {
    fn name(&self) -> &'static str {
        "rekall_diagram"
    }

    fn writes(&self) -> bool {
        true
    }

    fn description(&self) -> &'static str {
        texts::DIAGRAM
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .required_string(
                "anchors",
                "The project the diagram is for, `project:vega`, or a task and its project, `task:RK-12`. \
                 Labels, never titles.",
            )
            .required_string("title", "What the diagram shows, short, under 200 characters.")
            .required_string("question", "The request the diagram answers, in the words it was asked.")
            .required_object(
                "scenario",
                "The one concrete case the diagram follows, read before any sheet: `{\"situation\":\"In the Plan tab of RK-12 you drag step 4 above step 2\",\"example\":\"step 4 moves to position 2 and stops opening a session\",\"outcome\":\"the checklist reads 1, 4, 2, 3\"}`.",
            )
            .optional_object(
                "explanation",
                "Required on a walkthrough: the developer's answer before any arrow, `{\"answer\":\"A connection is bound once and its secret only reaches a terminal through a short-lived broker session…\",\"invariants\":[\"No column or prompt ever holds a raw credential.\"],\"chapters\":[{\"title\":\"Bind a shared connection\",\"summary\":\"…\",\"sheet\":0,\"fromMessage\":1,\"toMessage\":4}]}`. It may also carry `provenance`, `terms`, `objects`, rules as `{\"text\",\"steps\"}`, and chapters with `kind`, `variants` and `differences`, as the format below says.",
            )
            .required_object_array(
                "sheets",
                "One to eight sheets: `[{\"title\":\"Checkout\",\"mermaid\":\"sequenceDiagram\\n…\",\"links\":{\"S\":[{\"file\":\"src/order.rs\",\"startLine\":10,\"endLine\":80}]}}]`.",
            )
            .optional_string(
                "diagram",
                "The id of a diagram these sheets replace, as an earlier answer gave it. Omitted, a new diagram is created.",
            )
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let target = target_of(&Anchor::parse_all(Some(&args.required_string("anchors")?))?)?;
        let mut document = json!({ "sheets": sheets_argument(args.value("sheets"))? });
        for name in ["scenario", "explanation"] {
            if let Some(object) = object_argument(name, args.value(name))? {
                document[name] = object;
            }
        }
        let generated = GeneratedDiagram {
            target,
            diagram_id: diagram_id(args.optional_string("diagram"))?,
            title: args.required_string("title")?,
            question: args.required_string("question")?,
            document: DiagramService::read_generated_document(document).map_err(|e| told(e, ""))?,
        };
        let written = self.diagrams.write_generated(generated).await.map_err(|e| told(e, QUALIFY_WITH_PROJECT))?;
        Ok(written_report(&written))
    }
}

/// A project alone, or a task with the project that disambiguates it.
fn target_of(anchors: &[Anchor]) -> Result<DiagramTarget, ToolError> {
    if anchors.iter().any(|anchor| anchor.is("task") || !anchor.is_qualified()) {
        let task = AnchoredTask::from(anchors)?;
        return Ok(DiagramTarget::Task { project_label: task.project_label, task_code: task.task_code });
    }
    match AnchoredProject::alone(anchors) {
        Some(project) => Ok(DiagramTarget::Project { project }),
        None => Err(ToolError::Failure(
            "A diagram belongs to one project, and optionally one of its tasks: pass `project:<label>` or \
             `project:<label> task:<code>`, with `company:<name>` beside the label when two companies share it."
                .into(),
        )),
    }
}

/// The sheets as an array, or as a string holding one: some clients serialise a nested argument.
fn sheets_argument(argument: Option<&Value>) -> Result<Value, ToolError> {
    match argument {
        None => Err(ToolError::Illegal("'sheets' is required".into())),
        Some(Value::String(text)) => serde_json::from_str(text)
            .map_err(|error| ToolError::Illegal(format!("'sheets' is a string that is not a JSON array: {error}"))),
        Some(sheets) => Ok(sheets.clone()),
    }
}

/// An object argument as an object, or as a string holding one; left out, the validator decides
/// whether the document needed it.
fn object_argument(name: &str, argument: Option<&Value>) -> Result<Option<Value>, ToolError> {
    match argument {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(text)) => serde_json::from_str(text)
            .map(Some)
            .map_err(|error| ToolError::Illegal(format!("'{name}' is a string that is not a JSON object: {error}"))),
        Some(object) => Ok(Some(object.clone())),
    }
}

fn diagram_id(reference: Option<String>) -> Result<Option<Id>, ToolError> {
    reference
        .map(|text| {
            text.trim().parse::<Id>().map_err(|_| {
                ToolError::Illegal(format!("'diagram' is {text:?}, not a diagram id. Leave it out to create a new diagram."))
            })
        })
        .transpose()
}

fn written_report(written: &GeneratedDiagramView) -> String {
    let summary = &written.diagram.summary;
    let kinds: Vec<&str> = summary.kinds.iter().map(|kind| kind.name()).collect();
    let linked: usize = written.diagram.sheets.iter().map(|sheet| sheet.links.len()).sum();
    let mut out = format!(
        "Diagram \"{}\" {} on `{}` as `{}`: {} sheet{} ({}), {linked} element{} linked to code. The console's Diagrams \
         screen shows it now. To revise it, send every sheet again with `diagram` set to `{}`, keeping the ids of the \
         elements that stay.",
        summary.title,
        if written.replaced { "replaced" } else { "written" },
        written.anchors,
        summary.id,
        kinds.len(),
        plural(kinds.len()),
        kinds.join(", "),
        plural(linked),
        summary.id
    );
    if let Some(chapters) = chapter_count(written) {
        out.push_str(&format!(" Its walkthrough reads in {chapters} chapter{}.", plural(chapters)));
    }
    if !written.sources_checked {
        out.push_str(
            " The project has no folder, so its links were not held against the code and the console cannot open \
             them until one is set on the project page.",
        );
    }
    out
}

fn chapter_count(written: &GeneratedDiagramView) -> Option<usize> {
    written.diagram.explanation.as_ref().map(|explanation| explanation.chapters.len()).filter(|count| *count > 0)
}

fn plural(count: usize) -> &'static str {
    if count == 1 {
        ""
    } else {
        "s"
    }
}

#[cfg(test)]
#[path = "../../tests/unit/diagram/diagram_tool_tests.rs"]
mod tests;
