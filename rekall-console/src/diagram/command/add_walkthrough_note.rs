/// What a person pins on one step of a walkthrough: message `message` (`#n`) of sheet `sheet`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AddWalkthroughNote {
    pub sheet: usize,
    pub message: String,
    pub body: String,
}
