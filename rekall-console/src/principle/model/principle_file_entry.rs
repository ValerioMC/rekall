#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(in crate::principle) struct PrincipleFileEntry<'a> {
    pub topic: &'a str,
    pub title: &'a str,
    pub body_markdown: &'a str,
}
