use async_trait::async_trait;
use rekall_core::principle::{
    PrincipleGroupView, PrincipleLibraryService, PrincipleOrigin, PrincipleTopicView, PrincipleView, SharedPrincipleSetView,
};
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
    Set { language: String, framework: Option<String> },
    Project(ProjectRef),
}

#[derive(Debug, PartialEq)]
enum Wanted {
    Titles,
    Titled(String),
    EveryText,
}

/// The principles of one source, in topic order, under the heading that says which.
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
            Scope::Set { language, framework } => {
                vec![set_shelf(self.library.set(language, framework.as_deref()).await.map_err(|e| told(e, ""))?)]
            }
            Scope::Project(project) => {
                self.library.applying_to(project).await.map_err(|e| told(e, ""))?.into_iter().map(group_shelf).collect()
            }
        };
        Ok(shelves)
    }

    async fn library_listing(&self, shelves: &[Shelf]) -> Result<String, ToolError> {
        let topics = self.library.topics().await.map_err(|e| told(e, ""))?;
        Ok(format!("{}\n\n{}", topic_listing(&topics), listing(shelves)))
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
            .optional_string("language", "One shared language, by name, or `General`. Not with `anchors`.")
            .optional_string("framework", "One framework of that language, by name; only beside `language`.")
            .optional_string("anchors", "`project:vega`, for the principles that apply to that project. Not with `language`.")
            .optional_string("title", "One principle there, to read whole; only beside `language` or `anchors`.")
            .optional_boolean("whole", "`true` returns the text of every principle there; only beside `language` or `anchors`.")
            .build()
    }

    async fn execute(&self, arguments: Option<&Value>) -> Result<String, ToolError> {
        let args = Arguments::of(arguments);
        let scope = scope_of(&args)?;
        let wanted = wanted_of(&args, &scope)?;
        let shelves = self.shelves(&scope).await?;
        match wanted {
            Wanted::Titled(title) => titled(&shelves, &title),
            Wanted::EveryText => Ok(every_text(&shelves)),
            Wanted::Titles if scope == Scope::Library => self.library_listing(&shelves).await,
            Wanted::Titles => Ok(listing(&shelves)),
        }
    }
}

fn scope_of(args: &Arguments) -> Result<Scope, ToolError> {
    let framework = args.optional_string("framework");
    match (args.optional_string("language"), args.optional_string("anchors")) {
        (Some(language), None) => Ok(Scope::Set { language, framework }),
        (Some(_), Some(_)) => Err(ToolError::Failure("Pass `language` or `anchors`, not both.".into())),
        (None, _) if framework.is_some() => Err(ToolError::Failure("Pass `framework` only beside `language`.".into())),
        (None, Some(anchors)) => Ok(Scope::Project(AnchoredProject::from(&Anchor::parse_all(Some(&anchors))?)?.project)),
        (None, None) => Ok(Scope::Library),
    }
}

fn wanted_of(args: &Arguments, scope: &Scope) -> Result<Wanted, ToolError> {
    let wanted = match args.optional_string("title") {
        Some(title) => Wanted::Titled(title),
        None if args.flag("whole") => Wanted::EveryText,
        None => Wanted::Titles,
    };
    match wanted {
        Wanted::Titled(_) if *scope == Scope::Library => Err(ToolError::Failure("Pass `language` or `anchors` with `title`.".into())),
        Wanted::EveryText if *scope == Scope::Library => Err(ToolError::Failure("Pass `language` or `anchors` with `whole`.".into())),
        wanted => Ok(wanted),
    }
}

fn set_shelf(set: SharedPrincipleSetView) -> Shelf {
    let heading = source_name(&set.name, set.language.as_deref());
    Shelf { heading, description: set.description, principles: set.principles }
}

fn group_shelf(group: PrincipleGroupView) -> Shelf {
    let heading = match group.origin {
        PrincipleOrigin::Set { name, language, adopted, .. } => {
            let taken = if adopted { "taken whole" } else { "chosen one by one" };
            format!("{}: {taken}", source_name(&name, language.as_deref()))
        }
        PrincipleOrigin::Project => "The project's own".to_string(),
    };
    Shelf { heading, description: None, principles: group.principles }
}

fn source_name(name: &str, language: Option<&str>) -> String {
    match language {
        Some(language) => format!("{name}, a framework of {language}"),
        None => name.to_string(),
    }
}

fn topic_listing(topics: &[PrincipleTopicView]) -> String {
    let lines = topics.iter().map(|topic| match &topic.hint {
        Some(hint) => format!("\n- {}: {hint}", topic.name),
        None => format!("\n- {}", topic.name),
    });
    format!("## Topics{}", lines.collect::<String>())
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
    let mut topic = None;
    for principle in &shelf.principles {
        if topic != Some(principle.topic_id) {
            topic = Some(principle.topic_id);
            out.push_str(&format!("\n### {}", principle.topic));
        }
        out.push_str(&format!("\n- {} ({} characters)", principle.title, jstr::len(&principle.body_markdown)));
    }
    out
}

/// Every principle of that title: a project's own and a shared one may share it.
fn titled(shelves: &[Shelf], title: &str) -> Result<String, ToolError> {
    let found: Vec<String> = placed(shelves)
        .filter(|(_, principle)| principle.is_titled(title))
        .map(|(shelf, principle)| text_of(shelf, principle))
        .collect();
    if found.is_empty() {
        return Err(ToolError::Failure(format!("No principle titled '{title}' there.\n\n{}", listing(shelves))));
    }
    Ok(found.join("\n\n"))
}

fn every_text(shelves: &[Shelf]) -> String {
    let texts: Vec<String> = placed(shelves).map(|(shelf, principle)| text_of(shelf, principle)).collect();
    if texts.is_empty() {
        return listing(shelves);
    }
    texts.join("\n\n")
}

fn placed(shelves: &[Shelf]) -> impl Iterator<Item = (&Shelf, &PrincipleView)> {
    shelves.iter().flat_map(|shelf| shelf.principles.iter().map(move |principle| (shelf, principle)))
}

fn text_of(shelf: &Shelf, principle: &PrincipleView) -> String {
    format!("# {}\n{}, topic {}\n\n{}", principle.title, shelf.heading, principle.topic, principle.body_markdown)
}

#[cfg(test)]
#[path = "../../tests/unit/principle/principle_read_tool_tests.rs"]
mod tests;
