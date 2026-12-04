use super::*;

#[test]
fn the_task_id_is_read_in_camel_case() {
    let query: ContextFillQuery = serde_json::from_str(r#"{"taskId":"3f2a9c1e"}"#).unwrap();

    assert_eq!(query.task_id.as_deref(), Some("3f2a9c1e"));
}

#[test]
fn a_query_without_a_task_reads_as_absent() {
    let query: ContextFillQuery = serde_json::from_str("{}").unwrap();

    assert_eq!(query.task_id, None);
}
