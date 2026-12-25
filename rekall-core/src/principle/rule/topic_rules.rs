use rekall_kernel::{InternalFailure, RekallError, Result};
use rekall_store::repository::equals_ignore_case;
use rekall_store::{principle, principle_topic};

use crate::principle::rule::title_rules::kept;
use crate::principle::PrincipleView;

pub fn topic_named<'a>(topics: &'a [principle_topic::Model], name: &str) -> Result<&'a principle_topic::Model> {
    let wanted = kept(Some(name));
    topics.iter().find(|topic| equals_ignore_case(&topic.name, &wanted)).ok_or_else(|| no_such_topic(&wanted, topics))
}

fn no_such_topic(wanted: &str, topics: &[principle_topic::Model]) -> RekallError {
    let listed: Vec<String> = topics.iter().map(topic_line).collect();
    RekallError::illegal(format!("No topic named '{wanted}', so nothing was written. The topics are:\n{}", listed.join("\n")))
}

fn topic_line(topic: &principle_topic::Model) -> String {
    match &topic.hint {
        Some(hint) => format!("- {}: {hint}", topic.name),
        None => format!("- {}", topic.name),
    }
}

pub fn in_topic_order<'a>(
    topics: &[principle_topic::Model],
    principles: impl Iterator<Item = &'a principle::Model>,
) -> Result<Vec<PrincipleView>> {
    let mut placed = principles.map(|principle| Ok((place_of(topics, principle)?, principle))).collect::<Result<Vec<_>>>()?;
    placed.sort_by_key(|(place, _)| *place);
    Ok(placed.into_iter().map(|(place, principle)| PrincipleView::of(principle, &topics[place])).collect())
}

fn place_of(topics: &[principle_topic::Model], principle: &principle::Model) -> Result<usize> {
    topics.iter().position(|topic| topic.id == principle.topic_id).ok_or_else(|| {
        let message = format!("Principle {} is under a topic that does not exist", principle.id);
        RekallError::internal(InternalFailure::Integrity, message)
    })
}
