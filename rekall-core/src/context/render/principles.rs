use super::super::model::carried_principles::count_of;
use super::super::model::context_renderer::ContextRenderer;
use super::text::attribute;
use crate::context::CarriedPrinciples;
use crate::principle::{PrincipleGroupView, PrincipleOrigin, PrincipleView};

const HOW_TO_FOLLOW: &str = "These are the rules for how code is written in this project; follow every one in what you plan, \
build or change. They run from general to specific: General, for any language, then a language, its frameworks, and the project's own. Where two disagree, \
the more specific wins. Where one contradicts the task, a step or the repository's instructions, say so and ask.";

impl ContextRenderer {
    pub fn render_principles(&self, principles: &CarriedPrinciples) -> String {
        match principles {
            CarriedPrinciples::Whole(groups) => whole(groups),
            CarriedPrinciples::Counted(count) => counted(*count),
        }
    }
}

fn whole(groups: &[PrincipleGroupView]) -> String {
    if groups.is_empty() {
        return String::new();
    }
    let mut out = format!("\n<principles count=\"{}\">\n{HOW_TO_FOLLOW}\n", count_of(groups));
    for group in groups {
        for principle in &group.principles {
            out.push_str(&element(&group.origin, principle));
        }
    }
    out.push_str("</principles>\n");
    out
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
