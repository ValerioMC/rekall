use rekall_kernel::Id;
use rekall_store::principle_set;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NamedSet {
    pub id: Id,
    pub name: String,
    pub language: Option<String>,
}

impl NamedSet {
    pub fn among(set: &principle_set::Model, sets: &[principle_set::Model]) -> Self {
        let language = sets.iter().find(|other| Some(other.id) == set.parent_id).map(|other| other.name.clone());
        Self { id: set.id, name: set.name.clone(), language }
    }

    pub fn label(&self) -> String {
        match &self.language {
            Some(language) => format!("{language}/{}", self.name),
            None => self.name.clone(),
        }
    }
}
