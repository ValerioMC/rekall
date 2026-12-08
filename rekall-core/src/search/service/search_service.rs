use rekall_kernel::{jstr, Id, RekallError, Result};
use rekall_store::repository as repo;

use crate::{in_read, load, Ctx, ProjectRef, Tx};

use crate::search::{SearchHit, SearchHitKind};

pub const TERM_MIN: usize = 3;
pub const PER_KIND: usize = 8;
/// Characters kept either side of the match in an excerpt.
pub const EXCERPT_RADIUS: usize = 60;

#[derive(Clone)]
pub struct SearchService {
    ctx: Ctx,
}

impl SearchService {
    pub fn new(ctx: Ctx) -> Self {
        Self { ctx }
    }

    pub async fn search(&self, raw_term: Option<&str>) -> Result<Vec<SearchHit>> {
        self.search_scoped(raw_term, None).await
    }

    /// The same search restricted to what belongs to one project; a note counts when any of its tasks does.
    pub async fn search_in_project(&self, raw_term: Option<&str>, project_ref: &ProjectRef) -> Result<Vec<SearchHit>> {
        self.search_scoped(raw_term, Some(project_ref)).await
    }

    async fn search_scoped(&self, raw_term: Option<&str>, project_ref: Option<&ProjectRef>) -> Result<Vec<SearchHit>> {
        let term = jstr::collapse_whitespace(jstr::strip(raw_term.unwrap_or("")));
        if jstr::len(&term) < TERM_MIN {
            return Ok(Vec::new());
        }
        in_read!(&self.ctx, |tx| {
            let scope = match project_ref {
                Some(reference) => Some(load::resolve_project(tx.db(), reference).await?.id),
                None => None,
            };
            let mut hits = description_hits(&tx, &term, scope).await?;
            hits.extend(step_hits(&tx, &term, scope).await?);
            hits.extend(wrapup_hits(&tx, &term, scope).await?);
            hits.extend(note_hits(&tx, &term, scope).await?);
            hits.extend(page_hits(&tx, &term, scope).await?);
            hits.extend(entry_hits(&tx, &term, scope).await?);
            // Stable: within a kind, the newest first, and a title hit before a body hit.
            hits.sort_by_key(|hit| (hit.kind as usize, !contains(Some(&hit.title), &term)));
            Ok::<_, RekallError>(hits)
        })
    }
}

async fn description_hits(tx: &Tx, term: &str, scope: Option<Id>) -> Result<Vec<SearchHit>> {
    let mut hits = Vec::new();
    for task in repo::task::search_descriptions(tx.db(), term, candidates_wanted(scope)).await? {
        if !in_scope(scope, task.project_id) {
            continue;
        }
        if hits.len() == PER_KIND {
            break;
        }
        let shown = excerpt(task.description.as_deref(), term);
        hits.push(SearchHit::on_task(SearchHitKind::Description, &task, task.title.clone(), shown));
    }
    Ok(hits)
}

/// A step matched on its title alone shows the title as its excerpt.
async fn step_hits(tx: &Tx, term: &str, scope: Option<Id>) -> Result<Vec<SearchHit>> {
    let mut hits = Vec::new();
    for step in repo::task_step::search(tx.db(), term, candidates_wanted(scope)).await? {
        let task = load::task_or_unknown(tx.db(), step.task_id).await?;
        if !in_scope(scope, task.project_id) {
            continue;
        }
        if hits.len() == PER_KIND {
            break;
        }
        let texts = [step.guide_markdown.as_deref(), step.body_markdown.as_deref()];
        let shown = texts.into_iter().find(|text| contains(*text, term)).flatten().unwrap_or(&step.title);
        let hit = SearchHit::on_task(SearchHitKind::Step, &task, step.title.clone(), excerpt(Some(shown), term));
        hits.push(SearchHit { step_id: Some(step.id), ..hit });
    }
    Ok(hits)
}

async fn wrapup_hits(tx: &Tx, term: &str, scope: Option<Id>) -> Result<Vec<SearchHit>> {
    let mut hits = Vec::new();
    for wrapup in repo::wrapup::search(tx.db(), term, candidates_wanted(scope)).await? {
        let task = load::task_or_unknown(tx.db(), wrapup.task_id).await?;
        if !in_scope(scope, task.project_id) {
            continue;
        }
        if hits.len() == PER_KIND {
            break;
        }
        let shown = excerpt(Some(&wrapup.body_markdown), term);
        hits.push(SearchHit::on_task(SearchHitKind::Wrapup, &task, task.title.clone(), shown));
    }
    Ok(hits)
}

/// A note opens on the task it belongs to.
async fn note_hits(tx: &Tx, term: &str, scope: Option<Id>) -> Result<Vec<SearchHit>> {
    let mut hits = Vec::new();
    for document in repo::document::search_newest_first(tx.db(), term, candidates_wanted(scope)).await? {
        let task = repo::task::require(tx.db(), document.task_id).await?;
        if !in_scope(scope, task.project_id) {
            continue;
        }
        if hits.len() == PER_KIND {
            break;
        }
        let shown = if contains(Some(&document.body_markdown), term) { &document.body_markdown } else { &document.title };
        let hit = SearchHit::on_task(SearchHitKind::Note, &task, document.title.clone(), excerpt(Some(shown), term));
        hits.push(SearchHit { document_id: Some(document.id), context_anchor: document.anchor(), ..hit });
    }
    Ok(hits)
}

/// A page matched on its title alone shows the start of its body.
async fn page_hits(tx: &Tx, term: &str, scope: Option<Id>) -> Result<Vec<SearchHit>> {
    let mut hits = Vec::new();
    for page in repo::project_section::search(tx.db(), term, candidates_wanted(scope)).await? {
        if !in_scope(scope, page.project_id) {
            continue;
        }
        if hits.len() == PER_KIND {
            break;
        }
        let project = repo::project::require(tx.db(), page.project_id).await?;
        hits.push(SearchHit::page(&project, &page, excerpt(Some(&page.body_markdown), term)));
    }
    Ok(hits)
}

/// An entry shows the words around the match in its address, note or environment, and its address
/// when only its name matched.
async fn entry_hits(tx: &Tx, term: &str, scope: Option<Id>) -> Result<Vec<SearchHit>> {
    let mut hits = Vec::new();
    for entry in repo::section_coordinate::search(tx.db(), term, candidates_wanted(scope)).await? {
        if !in_scope(scope, entry.project_id) {
            continue;
        }
        if hits.len() == PER_KIND {
            break;
        }
        let project = repo::project::require(tx.db(), entry.project_id).await?;
        let page = repo::project_section::require(tx.db(), entry.section_id).await?;
        let shown = [&entry.address, &entry.note, &entry.environment]
            .into_iter()
            .find(|text| contains(Some(text), term))
            .unwrap_or(&entry.address);
        hits.push(SearchHit::entry(&project, &page, &entry, excerpt(Some(shown), term)));
    }
    Ok(hits)
}

fn candidates_wanted(scope: Option<Id>) -> usize {
    if scope.is_some() { usize::MAX } else { PER_KIND }
}

fn in_scope(scope: Option<Id>, project_id: Id) -> bool {
    scope.is_none_or(|wanted| wanted == project_id)
}

fn contains(text: Option<&str>, term: &str) -> bool {
    text.is_some_and(|t| t.to_lowercase().contains(&term.to_lowercase()))
}

/// The match with the radius either side, whitespace collapsed, cut at words.
pub fn excerpt(text: Option<&str>, term: &str) -> String {
    let Some(text) = text else {
        return String::new();
    };
    let flat_owned = jstr::collapse_whitespace(text);
    let flat = jstr::strip(&flat_owned);
    let length = jstr::len(flat);
    let lowered = flat.to_lowercase();
    let Some(at) = jstr::index_of(&lowered, &term.to_lowercase()) else {
        return if length <= EXCERPT_RADIUS * 2 {
            flat.to_string()
        } else {
            format!("{}…", jstr::strip_trailing(jstr::prefix(flat, EXCERPT_RADIUS * 2)))
        };
    };
    let term_length = jstr::len(term);
    let mut start = at.saturating_sub(EXCERPT_RADIUS);
    let mut end = length.min(at + term_length + EXCERPT_RADIUS);
    if start > 0 {
        if let Some(space) = jstr::index_of_from(flat, " ", start) {
            if space < at {
                start = space + 1;
            }
        }
    }
    if end < length {
        if let Some(space) = jstr::last_index_of_from(flat, " ", end) {
            if space > at + term_length {
                end = space;
            }
        }
    }
    format!(
        "{}{}{}",
        if start > 0 { "…" } else { "" },
        jstr::substring(flat, start, end),
        if end < length { "…" } else { "" }
    )
}

#[cfg(test)]
#[path = "../../../tests/unit/search/service/search_service_tests.rs"]
mod tests;
