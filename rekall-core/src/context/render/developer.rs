//! Who the developer is, read by a session before it writes anything meant for that person.

use crate::profile::DeveloperProfileView;

use super::super::model::context_renderer::ContextRenderer;
use super::text::indent;

impl ContextRenderer {
    /// The saved profile, its blank fields left out; nothing at all before one is saved.
    pub fn render_developer(&self, developer: &DeveloperProfileView) -> String {
        if developer.is_empty() {
            return String::new();
        }
        let fields = [
            ("role", &developer.role),
            ("familiar-with", &developer.familiar_with),
            ("explain-more", &developer.learning),
            ("preferences", &developer.preferences),
        ];
        let mut out = String::from(
            "\n<developer>\nThe person who reads what this session writes for a developer: step guides, notes, decisions, \
             deviations, wrapups, diagrams and knowledge pages. Pitch those to this profile; a step's detail, written for the session that works it, is not trimmed by it.\n",
        );
        for (name, value) in fields.into_iter().filter(|(_, value)| !value.is_empty()) {
            out.push_str(&format!("- `{name}`:\n{}\n", indent(value)));
        }
        out.push_str("</developer>\n");
        out
    }
}
