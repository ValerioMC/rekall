/// What a person saves. A field left out or blank is saved empty.
#[derive(Clone, Debug, Default)]
pub struct DeveloperProfileChange {
    pub role: Option<String>,
    pub familiar_with: Option<String>,
    pub learning: Option<String>,
    pub preferences: Option<String>,
}
