//! Finds a phrase in the text the console's filter does not reach: task descriptions, steps,
//! wrapups, notes, knowledge pages and Where to find it entries. The phrase is matched whole,
//! ignoring case; under three characters there is no search. At most eight hits per kind, newest
//! first, title hits before body hits.

mod model;
mod service;

pub use model::search_hit::SearchHit;
pub use model::search_hit_kind::SearchHitKind;
pub use service::search_service::{TERM_MIN, SearchService, excerpt};
