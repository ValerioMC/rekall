use super::super::model::carried_principles::count_of;
use super::super::model::context_renderer::ContextRenderer;
use super::text::attribute;
use crate::context::{CarriedPrinciples, PrincipleChoice};
use crate::principle::{PrincipleGroupView, PrincipleOrigin, PrincipleView, Recognition};

const HOW_TO_FOLLOW: &str = "These are the rules for how code is written in this project; follow every one in what you plan, \
build or change. They run from general to specific: General, for any language, then a language, its frameworks, and the project's own. Where two disagree, \
the more specific wins. Where one contradicts the task, a step or the repository's instructions, say so and ask.";

const SOME_NAMED: &str = "The sets below are not loaded, because the work was not named as touching them.";

const NOTHING_NAMED: &str = "Nothing names what this work touches, so read the work first and load what it touches.";

const HOW_TO_LOAD: &str = "Load a set with `rekall_load_principles` before the first change in its files: a claim is refused while it is missing.";

impl ContextRenderer {
    pub fn render_principles(&self, principles: &CarriedPrinciples) -> String {
        match principles {
            CarriedPrinciples::Whole(groups) => whole(groups),
            CarriedPrinciples::Chosen(choice) => chosen(choice),
            CarriedPrinciples::Counted(count) => counted(*count),
        }
    }

    pub fn render_principle_group(&self, group: &PrincipleGroupView) -> String {
        elements([group])
    }
}

fn whole(groups: &[PrincipleGroupView]) -> String {
    if groups.is_empty() {
        return String::new();
    }
    let mut out = format!("\n<principles count=\"{}\">\n{HOW_TO_FOLLOW}\n", count_of(groups));
    out.push_str(&elements(groups));
    out.push_str("</principles>\n");
    out
}

fn chosen(choice: &PrincipleChoice) -> String {
    if choice.groups.is_empty() {
        return String::new();
    }
    let loaded = choice.loaded();
    let count = count_of(loaded.iter().copied());
    let mut out = format!("\n<principles count=\"{count}\" of=\"{}\">\n{HOW_TO_FOLLOW}\n", count_of(&choice.groups));
    out.push_str(&elements(loaded));
    out.push_str(&not_loaded(choice));
    out.push_str("</principles>\n");
    out
}

fn elements<'a>(groups: impl IntoIterator<Item = &'a PrincipleGroupView>) -> String {
    groups.into_iter().flat_map(|group| group.principles.iter().map(move |principle| element(&group.origin, principle))).collect()
}

fn not_loaded(choice: &PrincipleChoice) -> String {
    let others = choice.not_loaded();
    if others.is_empty() {
        return String::new();
    }
    let lead = if choice.names.named.is_empty() { NOTHING_NAMED } else { SOME_NAMED };
    let lines: String = others.iter().map(|group| line(choice, group)).collect();
    format!("\n<not-loaded>\n{lead} {HOW_TO_LOAD}\n{lines}</not-loaded>\n")
}

fn line(choice: &PrincipleChoice, group: &PrincipleGroupView) -> String {
    let PrincipleOrigin::Set { name, language, .. } = &group.origin else {
        return String::new();
    };
    let label = match language {
        Some(language) => format!("{language}/{name}"),
        None => name.clone(),
    };
    let held = match group.principles.len() {
        1 => "1 principle".to_string(),
        many => format!("{many} principles"),
    };
    format!("- {label}: {held}{}\n", recognised_by(&choice.recognition_of(&group.origin), language.as_deref()))
}

fn recognised_by(recognition: &Recognition, language: Option<&str>) -> String {
    let lists = [("files", &recognition.file_patterns), ("packages", &recognition.package_names)];
    let named: Vec<String> = lists
        .into_iter()
        .filter(|(_, entries)| !entries.is_empty())
        .map(|(kind, entries)| format!("{kind} `{}`", entries.join("`, `")))
        .collect();
    match (named.is_empty(), language) {
        (false, _) => format!("; {}", named.join("; ")),
        (true, Some(language)) => format!("; every file of {language}"),
        (true, None) => "; every file".to_string(),
    }
}

fn counted(count: usize) -> String {
    let held = match count {
        0 => return String::new(),
        1 => "1 principle on how its code is written. It is".to_string(),
        many => format!("{many} principles on how its code is written. They are"),
    };
    format!(
        "\n<principles count=\"{count}\" loaded=\"false\">\nThe project has {held} not loaded, because this session writes no code. \
Before planning or changing code, read the ones the work needs with `rekall_read_principles`, passing `whole` for their text.\n</principles>\n"
    )
}

fn element(origin: &PrincipleOrigin, principle: &PrincipleView) -> String {
    format!(
        "\n<principle title=\"{}\" topic=\"{}\" {}>\n{}\n</principle>\n",
        attribute(&principle.title),
        attribute(&principle.topic),
        layer(origin),
        principle.body_markdown
    )
}

fn layer(origin: &PrincipleOrigin) -> String {
    match origin {
        PrincipleOrigin::Set { general: true, .. } => "general=\"true\"".to_string(),
        PrincipleOrigin::Set { name, language: None, .. } => format!("language=\"{}\"", attribute(name)),
        PrincipleOrigin::Set { name, language: Some(language), .. } => {
            format!("language=\"{}\" framework=\"{}\"", attribute(language), attribute(name))
        }
        PrincipleOrigin::Project => "own=\"true\"".to_string(),
    }
}
