use super::*;
use SessionProvider::{Antigravity, Claude, Codex};

#[test]
fn replacements_follow_provider_priority_and_omit_the_intended_provider() {
    for (intended, expected) in [
        (Claude, [Codex, Antigravity]),
        (Codex, [Claude, Antigravity]),
        (Antigravity, [Claude, Codex]),
    ] {
        assert_eq!(
            replacement_providers(intended).collect::<Vec<_>>(),
            expected
        );
    }
}
