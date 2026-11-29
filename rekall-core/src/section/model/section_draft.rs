/// A page as a session sends it: its title, its whole body and the context a new one is kept in.
#[derive(Clone, Copy, Debug)]
pub struct SectionDraft<'a> {
    pub title: Option<&'a str>,
    pub body: Option<&'a str>,
    pub context: Option<&'a str>,
}
