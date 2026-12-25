use rekall_kernel::{InternalFailure, RekallError, Result};
use rekall_store::{principle, principle_topic};

use crate::principle::PrincipleView;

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
