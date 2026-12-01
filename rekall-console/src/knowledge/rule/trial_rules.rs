//! What putting back a restructure's change takes: the later changes of the run on the same
//! record that have to go back with it, the writes that bring each record to how it was, and
//! whether a person edited a record after the run wrote it.

use std::collections::BTreeMap;

use rekall_core::knowledge::rule::{blueprint_change_rules, component_change_rules, coordinate_change_rules, page_change_rules};
use rekall_kernel::{Id, Result};
use rekall_store::repository as repo;
use rekall_store::{
    knowledge_change, knowledge_version, project, CoordinateSnapshot, KnowledgeAction, KnowledgeChangeStatus, KnowledgeSnapshot,
    KnowledgeSubject,
};
use sea_orm::ConnectionTrait;

pub(in crate::knowledge) const REVERTED: &str = "Replaced by a revert of a restructure";

/// One write that brings a record to how it was before the changes that go back.
#[derive(Debug, PartialEq, Eq)]
pub(in crate::knowledge) enum RecordStep {
    Restore { version_id: Id },
    DeletePage { page_id: Id },
    DeleteComponent { component_id: Id },
}

/// The changes that go back together, the one asked for first, and the writes that do it.
#[derive(Debug)]
pub(in crate::knowledge) struct Reversal {
    pub changes: Vec<knowledge_change::Model>,
    pub steps: Vec<RecordStep>,
}

#[derive(Debug)]
pub(in crate::knowledge) enum ReversalOutcome {
    Ready(Reversal),
    Refused(String),
}

pub(in crate::knowledge) fn is_live(change: &knowledge_change::Model) -> bool {
    matches!(change.status(), KnowledgeChangeStatus::OnTrial | KnowledgeChangeStatus::Kept)
}

/// How `change` goes back, given every change of its run as `run`.
pub(in crate::knowledge) async fn reversal(
    db: &impl ConnectionTrait,
    project: &project::Model,
    change: &knowledge_change::Model,
    run: &[knowledge_change::Model],
) -> Result<ReversalOutcome> {
    let mut members = vec![change.clone()];
    let mut touches: Vec<Touch> = Vec::new();
    let mut at = 0;
    while at < members.len() {
        let member = members[at].clone();
        at += 1;
        let own = match touches_of(db, project, &member).await? {
            Ok(own) => own,
            Err(refusal) => return Ok(ReversalOutcome::Refused(refusal)),
        };
        for touch in &own {
            match later_members(db, touch, run, &members).await? {
                Ok(later) => members.extend(later),
                Err(refusal) => return Ok(ReversalOutcome::Refused(refusal)),
            }
        }
        touches.extend(own);
    }
    Ok(ReversalOutcome::Ready(Reversal { changes: members, steps: steps_of(&touches) }))
}

/// Whether the record an accepted change wrote is no longer as it wrote it.
pub(in crate::knowledge) async fn edited_since(db: &impl ConnectionTrait, project: &project::Model, change: &knowledge_change::Model) -> Result<bool> {
    let Some(after) = &change.after_snapshot else {
        return Ok(false);
    };
    let now = match after {
        KnowledgeSnapshot::Page(page) => page_change_rules::current(db, project.id, &page.title).await?.map(|(_, now)| KnowledgeSnapshot::Page(now)),
        KnowledgeSnapshot::Coordinate(entry) => coordinate_change_rules::current(db, project.id, &entry.name, &entry.environment)
            .await?
            .map(|(_, now)| KnowledgeSnapshot::Coordinate(now)),
        KnowledgeSnapshot::Component(component) => {
            component_change_rules::current(db, project.id, &component.name).await?.map(|(_, now)| KnowledgeSnapshot::Component(now))
        }
        KnowledgeSnapshot::Blueprint(_) => Some(KnowledgeSnapshot::Blueprint(blueprint_change_rules::current(project))),
    };
    Ok(match (after, now) {
        (_, None) => true,
        (KnowledgeSnapshot::Coordinate(written), Some(KnowledgeSnapshot::Coordinate(now))) => without_page_title(written) != without_page_title(&now),
        (written, Some(now)) => *written != now,
    })
}

fn without_page_title(entry: &CoordinateSnapshot) -> CoordinateSnapshot {
    CoordinateSnapshot { page: String::new(), ..entry.clone() }
}

/// A record a change wrote, with the version the write replaced; none for a record the change created.
struct Touch {
    record_id: Id,
    replaced: Option<knowledge_version::Model>,
    created: Option<Created>,
}

#[derive(Clone, Copy)]
enum Created {
    Page,
    Component,
}

async fn touches_of(db: &impl ConnectionTrait, project: &project::Model, change: &knowledge_change::Model) -> Result<std::result::Result<Vec<Touch>, String>> {
    let versions = repo::knowledge_version::list_of_changes(db, vec![change.id]).await?;
    let mut latest: BTreeMap<Id, knowledge_version::Model> = BTreeMap::new();
    for version in versions.into_iter().filter(|version| version.reason != REVERTED) {
        latest.insert(version.record_id, version);
    }
    if !latest.is_empty() {
        return Ok(Ok(latest.into_values().map(|version| Touch { record_id: version.record_id, replaced: Some(version), created: None }).collect()));
    }
    if change.action != KnowledgeAction::Add {
        return Ok(Err("The text this change replaced is no longer kept.".to_string()));
    }
    created_by(db, project, change).await
}

async fn created_by(db: &impl ConnectionTrait, project: &project::Model, change: &knowledge_change::Model) -> Result<std::result::Result<Vec<Touch>, String>> {
    match (change.subject, &change.after_snapshot) {
        (KnowledgeSubject::Page, Some(KnowledgeSnapshot::Page(after))) => Ok(match page_change_rules::current(db, project.id, &after.title).await? {
            Some((page, _)) => Ok(vec![Touch { record_id: page.id, replaced: None, created: Some(Created::Page) }]),
            None => Err(format!("The page '{}' is no longer there.", after.title)),
        }),
        (KnowledgeSubject::Component, Some(KnowledgeSnapshot::Component(after))) => {
            Ok(match component_change_rules::current(db, project.id, &after.name).await? {
                Some((component, _)) => Ok(vec![Touch { record_id: component.id, replaced: None, created: Some(Created::Component) }]),
                None => Err(format!("The component '{}' is no longer there.", after.name)),
            })
        }
        _ => Ok(Err("The text this change replaced is no longer kept.".to_string())),
    }
}

/// The changes of the run that wrote the record after `touch` did and are still applied. Any other
/// later write to the record, a restore or a change outside the run, stops the revert.
async fn later_members(
    db: &impl ConnectionTrait,
    touch: &Touch,
    run: &[knowledge_change::Model],
    members: &[knowledge_change::Model],
) -> Result<std::result::Result<Vec<knowledge_change::Model>, String>> {
    let after_number = touch.replaced.as_ref().map_or(0, |version| version.number);
    let mut found = Vec::new();
    for version in repo::knowledge_version::list_of_record_newest_first(db, touch.record_id).await? {
        if version.number <= after_number || version.reason == REVERTED {
            continue;
        }
        let owner = version.change_id.and_then(|id| run.iter().find(|change| change.id == id));
        match owner {
            Some(owner) if is_live(owner) && !members.iter().any(|member| member.id == owner.id) => found.push(owner.clone()),
            Some(_) => {}
            None => return Ok(Err(format!("The record was replaced again after this change ({}). Use its History instead.", version.reason.to_lowercase()))),
        }
    }
    Ok(Ok(found))
}

fn steps_of(touches: &[Touch]) -> Vec<RecordStep> {
    let mut by_record: BTreeMap<Id, Vec<&Touch>> = BTreeMap::new();
    for touch in touches {
        by_record.entry(touch.record_id).or_default().push(touch);
    }
    by_record.into_iter().filter_map(|(record_id, touched)| step_of(record_id, &touched)).collect()
}

fn step_of(record_id: Id, touched: &[&Touch]) -> Option<RecordStep> {
    if let Some(created) = touched.iter().find_map(|touch| touch.created) {
        return Some(match created {
            Created::Page => RecordStep::DeletePage { page_id: record_id },
            Created::Component => RecordStep::DeleteComponent { component_id: record_id },
        });
    }
    let earliest = touched.iter().filter_map(|touch| touch.replaced.as_ref()).min_by_key(|version| version.number)?;
    Some(RecordStep::Restore { version_id: earliest.id })
}
