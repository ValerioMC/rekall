/// What a person pins on one step of a walkthrough, named `#n` or `s#n`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AddWalkthroughNote {
    pub step: String,
    pub body: String,
}
