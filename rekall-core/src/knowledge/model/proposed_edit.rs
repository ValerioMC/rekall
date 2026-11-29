use crate::knowledge::{BlueprintEdit, ComponentEdit, CoordinateEdit, PageEdit};

/// One edit of the knowledge base, by the kind of record it is about.
#[derive(Clone, Debug)]
pub enum ProposedEdit {
    Page(PageEdit),
    Coordinate(CoordinateEdit),
    Blueprint(BlueprintEdit),
    Component(ComponentEdit),
}
