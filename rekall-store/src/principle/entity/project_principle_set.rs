//! A project adopting a whole set: every principle the set holds, now and later.

use rekall_kernel::Id;
use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "project_principle_set")]
pub struct Model {
    #[sea_orm(primary_key, auto_increment = false)]
    pub project_id: Id,
    #[sea_orm(primary_key, auto_increment = false)]
    pub set_id: Id,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(belongs_to = "crate::project::Entity", from = "Column::ProjectId", to = "crate::project::Column::Id", on_delete = "Cascade")]
    Project,
    #[sea_orm(belongs_to = "crate::principle_set::Entity", from = "Column::SetId", to = "crate::principle_set::Column::Id", on_delete = "Cascade")]
    Set,
}

impl ActiveModelBehavior for ActiveModel {}
