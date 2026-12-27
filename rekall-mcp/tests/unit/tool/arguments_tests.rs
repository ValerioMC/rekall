use serde_json::json;

use super::Arguments;

#[test]
fn a_list_of_names_arrives_as_an_array_or_as_a_string_holding_one() {
    let node = json!({ "listed": ["Rust"], "quoted": "[\"Rust\"]", "empty": [], "none": null });
    let arguments = Arguments::of(Some(&node));

    assert_eq!(arguments.optional_names("listed").unwrap(), Some(vec!["Rust".to_string()]));
    assert_eq!(arguments.optional_names("quoted").unwrap(), Some(vec!["Rust".to_string()]));
    assert_eq!(arguments.optional_names("empty").unwrap(), Some(Vec::new()));
    assert_eq!(arguments.optional_names("none").unwrap(), None);
    assert_eq!(arguments.optional_names("absent").unwrap(), None);
}

#[test]
fn anything_else_is_refused_naming_the_argument() {
    let node = json!({ "principles": "Rust" });

    let refused = Arguments::of(Some(&node)).optional_names("principles").unwrap_err();

    assert!(format!("{refused:?}").contains("'principles' is a list of names"), "{refused:?}");
}
