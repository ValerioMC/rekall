use rekall_store::SessionProvider;

pub fn replacement_providers(intended: SessionProvider) -> impl Iterator<Item = SessionProvider> {
    [
        SessionProvider::Claude,
        SessionProvider::Codex,
        SessionProvider::Antigravity,
    ]
    .into_iter()
    .filter(move |provider| *provider != intended)
}

#[cfg(test)]
#[path = "../../../tests/unit/queue/provider_order_tests.rs"]
mod tests;
