//! The rules on how code is written in the project, each one whole.

use super::super::model::context_renderer::ContextRenderer;
use super::text::attribute;
use crate::principle::{PrincipleGroupView, PrincipleOrigin, PrincipleView};

const HOW_TO_FOLLOW: &str = "These are the rules for how code is written in this project; follow every one in what you plan, \
build or change. They run from general to specific: General, for any language, then a language, its frameworks, and the project's own. Where two disagree, \
the more specific wins. Where one contradicts the task, a step or the repository's instructions, say so and ask.";

impl ContextRenderer {
    pub fn render_principles(&self, groups: &[PrincipleGroupView]) -> String {
        if groups.is_empty() {
            return String::new();
        }
        let count: usize = groups.iter().map(|group| group.principles.len()).sum();
        let mut out = format!("\n<principles count=\"{count}\">\n{HOW_TO_FOLLOW}\n");
        for group in groups {
            for principle in &group.principles {
                out.push_str(&element(&group.origin, principle));
            }
        }
        out.push_str("</principles>\n");
        out
    }
}

/// The body is written as stored: its cap is the length a context never cuts.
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
