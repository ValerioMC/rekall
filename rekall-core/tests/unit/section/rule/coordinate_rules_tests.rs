use super::*;

fn refusal(result: Result<String>) -> String {
    result.unwrap_err().message().to_string()
}

#[test]
fn a_name_and_an_address_are_trimmed_and_must_say_something() {
    assert_eq!(name(Some("  Payments dashboard ")).unwrap(), "Payments dashboard");
    assert_eq!(address(Some(" https://grafana.vega.example/d/payments ")).unwrap(), "https://grafana.vega.example/d/payments");
    assert!(refusal(name(Some("  "))).contains("needs a name"));
    assert!(refusal(address(None)).contains("needs an address"));
}

#[test]
fn an_environment_and_a_note_may_be_left_empty() {
    assert_eq!(environment(None).unwrap(), "");
    assert_eq!(environment(Some(" production ")).unwrap(), "production");
    assert_eq!(note(Some("   ")).unwrap(), "");
}

#[test]
fn each_field_past_its_column_is_refused_with_its_length() {
    assert!(refusal(name(Some(&"n".repeat(201)))).contains("name is capped at 200 characters and this one is 201"));
    assert!(refusal(address(Some(&"a".repeat(1_001)))).contains("address is capped at 1000"));
    assert!(refusal(environment(Some(&"e".repeat(61)))).contains("environment is capped at 60"));
    assert!(refusal(note(Some(&"n".repeat(501)))).contains("note is capped at 500"));
}

#[test]
fn a_url_with_a_user_or_password_is_refused_and_points_at_connections() {
    for held in [
        "https://admin:hunter2@grafana.vega.example/d/payments",
        "https://ghp_abc@github.com/acme/vega",
        "psql postgres://app:secret@db.vega.example:5432/payments",
        "curl 'http://ops@internal.example'",
    ] {
        assert!(refusal(address(Some(held))).contains("keep the credential in Connections"), "{held}");
    }
}

#[test]
fn a_query_parameter_that_carries_a_secret_is_refused_whatever_its_case() {
    for parameter in ["token", "access_token", "password", "secret", "api_key", "apikey", "API_KEY"] {
        let held = format!("https://grafana.vega.example/d/payments?orgId=1&{parameter}=abc");
        assert!(refusal(address(Some(&held))).contains("holds a credential"), "{held}");
    }
    assert!(address(Some("https://x.example/#/board?token=abc")).is_err());
}

#[test]
fn urls_commands_and_paths_without_a_credential_are_kept_as_written() {
    for kept in [
        "https://grafana.vega.example/alerting/list?search=payments",
        "https://x.example/search?tokens=3&q=password",
        "kubectl rollout undo deploy/payments-api -n payments",
        "git clone git@github.com:acme/vega.git",
        "docs/runbooks/payments.md",
        "localhost:5432/payments",
        "mail ops@vega.example when https://status.vega.example is red",
    ] {
        assert_eq!(address(Some(kept)).unwrap(), kept);
    }
}

#[test]
fn an_entry_is_called_by_its_name_and_environment() {
    let now = rekall_kernel::Instant::now();
    let entry = section_coordinate::Model {
        id: Id::random(),
        project_id: Id::random(),
        section_id: Id::random(),
        name: "Payments dashboard".into(),
        address: "https://grafana.vega.example".into(),
        environment: "production".into(),
        note: String::new(),
        project_connection_id: None,
        source_task_id: None,
        position: 0,
        created_at: now,
        updated_at: now,
    };

    assert_eq!(called(&entry), "'Payments dashboard' for production");
    assert_eq!(called(&section_coordinate::Model { environment: String::new(), ..entry }), "'Payments dashboard'");
}
