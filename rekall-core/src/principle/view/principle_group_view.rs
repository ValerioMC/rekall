use serde::Serialize;

use crate::principle::{PrincipleOrigin, PrincipleView};

/// The principles of one origin that apply to a project; never empty.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct PrincipleGroupView {
    pub origin: PrincipleOrigin,
    pub principles: Vec<PrincipleView>,
}
