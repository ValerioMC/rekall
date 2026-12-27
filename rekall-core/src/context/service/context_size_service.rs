use std::collections::HashSet;

use rekall_kernel::{jstr, Id, Result};
use rekall_store::DocumentContextMode;

use crate::context::rule::principle_pieces::principle_pieces;
use crate::context::{CarriedPrinciples, ContextRenderer, ContextService, SessionPictures, SessionPurpose};
use crate::component::ComponentReferences;
use crate::{in_read, Ctx};

use crate::context::{ContextSize, ContextSizePart};

pub const CHARACTERS_PER_TOKEN: f64 = 3.5;

#[derive(Clone)]
pub struct ContextSizeService {
    ctx: Ctx,
    context: ContextService,
    pictures: SessionPictures,
}

impl ContextSizeService {
    pub fn new(ctx: Ctx, context: ContextService, pictures: SessionPictures) -> Self {
        Self { ctx, context, pictures }
    }

    pub async fn measure(&self, task_id: Id) -> Result<ContextSize> {
        in_read!(&self.ctx, |tx| {
            let renderer = ContextRenderer;
            let records = self.context.for_task_in(&tx, task_id, SessionPurpose::Work).await?;
            let developer = self.context.developer_in(&tx).await?;
            let rendered = renderer.render(&developer, &records);
            let pictures = self.pictures.block_for(&rendered);
            let total = jstr::len(&self.pictures.appended_to(rendered));
            let project = records.first().expect("for_task returns the project and the task");
            let task = records.last().expect("for_task returns the project and the task");

            let mut references = ComponentReferences::new(task.component_lookup.as_deref())
                .with_connections(&task.connection_lookup)
                .with_tasks(&task.task_lookup);
            let mut parts = Vec::new();
            add_part(&mut parts, "Pictures folder", &pictures, false);
            add_part(&mut parts, "Developer profile", &renderer.render_developer(&developer), false);
            add_part(&mut parts, "Components", &renderer.render_components(&project.components), false);
            add_part(&mut parts, "Connections", &renderer.render_connections(&project.connections), false);
            parts.extend(principles_part(renderer, &project.principles));
            add_part(&mut parts, "Description", &renderer.render_description(task.description.as_deref(), &mut references), false);
            add_part(&mut parts, "Review feedback", &renderer.render_review_feedback(task.review_feedback.as_deref()), false);
            add_part(&mut parts, "Mockup review", &renderer.render_mockup(task.mockup_review.as_ref()), false);
            add_part(&mut parts, "Steps", &renderer.render_steps(&task.steps, &task.step_connections, task.wrapup.as_ref(), &mut references), false);
            add_part(&mut parts, "Wrapup", &renderer.render_wrapup(task.wrapup.as_ref(), &task.wrapup_freshness), false);
            add_part(&mut parts, "Commits", &renderer.render_commits(&task.commits), false);
            add_part(&mut parts, "Deviations", &renderer.render_deviations(&task.deviations), false);
            add_part(&mut parts, "Decisions", &renderer.render_decisions(&task.decisions), false);
            add_part(&mut parts, "Thread", &renderer.render_thread(&task.thread), false);
            for document in &task.documents {
                add_part(
                    &mut parts,
                    &format!("Note: {}", document.title),
                    &renderer.render_documents(std::slice::from_ref(document)),
                    document.context_mode == DocumentContextMode::Reference,
                );
            }
            for referenced in task.references.iter().filter(|record| record.kind == "Task") {
                add_part(&mut parts, &format!("Referenced task: {}", referenced.label), &renderer.render_record(referenced, 3, &mut HashSet::new()), false);
            }
            for epic in task.references.iter().filter(|record| record.kind == "Epic") {
                add_part(&mut parts, &format!("Epic: {}", epic.label), &renderer.render_record(epic, 3, &mut HashSet::new()), false);
            }
            let measured: usize = parts.iter().map(|p| p.characters).sum();
            if total > measured {
                parts.push(ContextSizePart {
                    label: "Project, blueprint and headings".into(),
                    characters: total - measured,
                    reference: false,
                    pieces: Vec::new(),
                });
            }
            parts.sort_by(|a, b| b.characters.cmp(&a.characters));
            Ok(ContextSize { characters: total, estimated_tokens: estimate_tokens(total), parts })
        })
    }
}

pub fn estimate_tokens(characters: usize) -> usize {
    (characters as f64 / CHARACTERS_PER_TOKEN).ceil() as usize
}

fn add_part(parts: &mut Vec<ContextSizePart>, label: &str, rendered: &str, reference: bool) {
    parts.extend(part_of(label, rendered, reference));
}

fn part_of(label: &str, rendered: &str, reference: bool) -> Option<ContextSizePart> {
    (!rendered.is_empty())
        .then(|| ContextSizePart { label: label.to_string(), characters: jstr::len(rendered), reference, pieces: Vec::new() })
}

fn principles_part(renderer: ContextRenderer, principles: &CarriedPrinciples) -> Option<ContextSizePart> {
    let part = part_of("Principles", &renderer.render_principles(principles), false)?;
    let pieces = principle_pieces(principles, |group| jstr::len(&renderer.render_principle_group(group)));
    Some(ContextSizePart { pieces, ..part })
}
