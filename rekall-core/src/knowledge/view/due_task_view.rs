/// A task waiting to be read, with the length of the sources a read of it returns.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DueTaskView {
    pub code: String,
    pub title: String,
    pub characters: usize,
}
