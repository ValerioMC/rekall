use super::*;

fn read(json: &str) -> serde_json::Result<TaskStepProviderRequest> {
    serde_json::from_str(json)
}

#[test]
fn a_provider_is_named_in_capitals() {
    assert_eq!(read(r#"{"provider":"CLAUDE"}"#).unwrap().provider, Some(SessionProvider::Claude));
    assert_eq!(read(r#"{"provider":"CODEX"}"#).unwrap().provider, Some(SessionProvider::Codex));
    assert_eq!(read(r#"{"provider":"ANTIGRAVITY"}"#).unwrap().provider, Some(SessionProvider::Antigravity));
}

#[test]
fn a_request_without_a_provider_leaves_it_for_the_controller_to_refuse() {
    assert_eq!(read("{}").unwrap().provider, None);
}

#[test]
fn a_provider_that_is_not_one_is_refused() {
    assert!(read(r#"{"provider":"GEMINI"}"#).is_err());
}
