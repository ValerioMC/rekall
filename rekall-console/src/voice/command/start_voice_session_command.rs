use rekall_store::SessionProvider;

#[derive(Clone, Debug)]
pub struct StartVoiceSessionCommand {
    pub provider: SessionProvider,
    pub model: Option<String>,
    pub effort: Option<String>,
    pub language: Option<String>,
}
