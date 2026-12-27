use rekall_core::principle::{PrincipleGroupView, PrincipleOrigin, PrincipleView, SharedPrincipleSetView};

/// The principles of one source, in topic order, under the heading that says which.
pub(super) struct Shelf {
    pub heading: String,
    pub description: Option<String>,
    pub principles: Vec<PrincipleView>,
}

pub(super) fn set_shelf(set: SharedPrincipleSetView) -> Shelf {
    let heading = source_name(&set.name, set.language.as_deref());
    Shelf { heading, description: set.description, principles: set.principles }
}

pub(super) fn group_shelf(group: PrincipleGroupView) -> Shelf {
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

pub(super) fn placed(shelves: &[Shelf]) -> impl Iterator<Item = (&Shelf, &PrincipleView)> {
    shelves.iter().flat_map(|shelf| shelf.principles.iter().map(move |principle| (shelf, principle)))
}

pub(super) fn text_of(shelf: &Shelf, principle: &PrincipleView) -> String {
    format!("# {}\n{}, topic {}\n\n{}", principle.title, shelf.heading, principle.topic, principle.body_markdown)
}
