#[derive(Clone, Copy, Debug, Default)]
pub struct StepRewrite<'a> {
    pub title: Option<&'a str>,
    pub guide_markdown: Option<&'a str>,
    pub body_markdown: Option<&'a str>,
    pub principles: Option<&'a [String]>,
}

impl StepRewrite<'_> {
    pub(in crate::step) fn changes_nothing(&self) -> bool {
        self.title.is_none() && self.guide_markdown.is_none() && self.body_markdown.is_none() && self.principles.is_none()
    }
}
