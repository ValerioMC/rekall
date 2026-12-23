use async_trait::async_trait;
use rekall_core::principle::{PrincipleGroupView, PrincipleLibraryService, PrincipleOrigin, PrincipleView, SharedPrincipleSetView};
use rekall_core::ProjectRef;
use rekall_kernel::jstr;
use serde_json::Value;

use crate::protocol::{McpTool, ToolError, ToolSchema};
use crate::texts;
use crate::tool::{told, Anchor, AnchoredProject, Arguments};

/// Lets a session see what principles there are before it writes one. It writes nothing.
pub struct PrincipleReadTool {
    library: PrincipleLibraryService,
}

/// What a read is about.
#[derive(Debug, PartialEq)]
enum Scope {
    Library,
    Set(String),
    Project(ProjectRef),
}

/// The principles of one set or origin, under the heading that says which.
struct Shelf {
    heading: String,
    description: Option<String>,
    principles: Vec<PrincipleView>,
}

impl PrincipleReadTool {
    pub fn new(library: PrincipleLibraryService) -> Self {
        Self { library }
    }

    async fn shelves(&self, scope: &Scope) -> Result<Vec<Shelf>, ToolError> {
        let shelves = match scope {
            Scope::Library => self.library.sets().await.map_err(|e| told(e, ""))?.into_iter().map(set_shelf).collect(),
            Scope::Set(name) => vec![set_shelf(self.library.set(name).await.map_err(|e| told(e, ""))?)],
            Scope::Project(project) => {
                self.library.applying_to(project).await.map_err(|e| told(e, ""))?.into_iter().map(group_shelf).collect()
            }
        };
        Ok(shelves)
    }
}

#[async_trait]
impl McpTool for PrincipleReadTool {
    fn name(&self) -> &'static str {
        "rekall_read_principles"
    }

    fn description(&self) -> &'static str {
        texts::READ_PRINCIPLES
    }

    fn input_schema(&self) -> Value {
        ToolSchema::object()
            .optional_string("set", "One shared set, by name. Not with `anchors`.")
            .optional_string("anchors", "`project:vega`, for the principles that apply to that project. Not with `set`.")
            .optional_string("title", "One principle of that set or project, to read whole; only beside `set` or `anchors`.")
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let scope = scope_of(&args)?;
        let shelves = self.shelves(&scope).await?;
        match args.optional_string("title") {
            Some(_) if scope == Scope::Library => Err(ToolError::Failure("Pass `set` or `anchors` with `title`.".into())),
            Some(title) => whole(&shelves, &title),
            None => Ok(listing(&shelves)),
        }
    }
}

fn scope_of(args: &Arguments) -> Result<Scope, ToolError> {
    match (args.optional_string("set"), args.optional_string("anchors")) {
        (None, None) => Ok(Scope::Library),
        (Some(name), None) => Ok(Scope::Set(name)),
        (None, Some(anchors)) => Ok(Scope::Project(AnchoredProject::from(&Anchor::parse_all(Some(&anchors))?)?.project)),
        (Some(_), Some(_)) => Err(ToolError::Failure("Pass `set` or `anchors`, not both.".into())),
    }
}

fn set_shelf(set: SharedPrincipleSetView) -> Shelf {
    Shelf { heading: format!("Set \"{}\"", set.name), description: set.description, principles: set.principles }
}

fn group_shelf(group: PrincipleGroupView) -> Shelf {
    let heading = match group.origin {
        PrincipleOrigin::Set { name, adopted: true, .. } => format!("Set \"{name}\", adopted whole"),
        PrincipleOrigin::Set { name, adopted: false, .. } => format!("Set \"{name}\", picked from"),
        PrincipleOrigin::Project => "The project's own".to_string(),
    };
    Shelf { heading, description: None, principles: group.principles }
}

fn listing(shelves: &[Shelf]) -> String {
    if shelves.is_empty() {
        return "There are no principles here yet. `rekall_principle` writes one.".to_string();
    }
    shelves.iter().map(titles).collect::<Vec<_>>().join("\n\n")
}

fn titles(shelf: &Shelf) -> String {
    let mut out = format!("## {}", shelf.heading);
    if let Some(description) = &shelf.description {
        out.push_str(&format!("\n{description}"));
    }
    if shelf.principles.is_empty() {
        out.push_str("\nNo principles yet.");
    }
    for principle in &shelf.principles {
        out.push_str(&format!("\n- {} ({} characters)", principle.title, jstr::len(&principle.body_markdown)));
    }
    out
}

/// Every principle of that title: a project's own and a shared one may share it.
fn whole(shelves: &[Shelf], title: &str) -> Result<String, ToolError> {
    let found: Vec<String> = shelves
        .iter()
        .flat_map(|shelf| shelf.principles.iter().map(move |principle| (shelf, principle)))
        .filter(|(_, principle)| principle.is_titled(title))
        .map(|(shelf, principle)| format!("# {}\n{}\n\n{}", principle.title, shelf.heading, principle.body_markdown))
        .collect();
    if found.is_empty() {
        return Err(ToolError::Failure(format!("No principle titled '{title}' there.\n\n{}", listing(shelves))));
    }
    Ok(found.join("\n\n"))
}

#[cfg(test)]
#[path = "../../tests/unit/principle/principle_read_tool_tests.rs"]
mod tests;
