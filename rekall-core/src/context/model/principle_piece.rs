use serde::Serialize;

use crate::context::{PieceKind, PieceReason};
use crate::principle::{PrincipleGroupView, PrincipleOrigin};

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PrinciplePiece {
    pub name: String,
    pub language: Option<String>,
    pub kind: PieceKind,
    pub characters: usize,
    pub loads: bool,
    pub reason: PieceReason,
}

impl PrinciplePiece {
    pub(in crate::context) fn of(group: &PrincipleGroupView, characters: usize, reason: PieceReason) -> Self {
        let (name, language, kind) = match &group.origin {
            PrincipleOrigin::Set { name, general: true, .. } => (name.clone(), None, PieceKind::General),
            PrincipleOrigin::Set { name, language: None, .. } => (name.clone(), None, PieceKind::Language),
            PrincipleOrigin::Set { name, language, .. } => (name.clone(), language.clone(), PieceKind::Framework),
            PrincipleOrigin::Project => (String::new(), None, PieceKind::Own),
        };
        let loads = reason != PieceReason::NotNamed;
        Self { name, language, kind, characters, loads, reason }
    }
}
