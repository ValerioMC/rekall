use rekall_kernel::{Id, Instant};

use super::*;

fn a_set(name: &str, parent: Option<&principle_set::Model>) -> principle_set::Model {
    let now = Instant::EPOCH;
    let parent_id = parent.map(|parent| parent.id);
    principle_set::Model { id: Id::random(), parent_id, name: name.into(), description: None, general: false, file_patterns: None, package_names: None, created_at: now, updated_at: now }
}

#[test]
fn each_language_is_followed_by_its_frameworks_all_by_name_ignoring_case() {
    let typescript = a_set("TypeScript", None);
    let rust = a_set("rust", None);
    let vue = a_set("Vue", Some(&typescript));
    let tauri = a_set("Tauri", Some(&rust));
    let rest = a_set("REST interface", Some(&rust));
    let java = a_set("Java", None);

    let ordered = library_order(vec![vue, tauri, typescript, rest, rust, java]);

    let names: Vec<&str> = ordered.iter().map(|set| set.name.as_str()).collect();
    assert_eq!(names, ["Java", "rust", "REST interface", "Tauri", "TypeScript", "Vue"]);
}

#[test]
fn general_comes_before_a_language_whose_name_sorts_first() {
    let general = principle_set::Model { general: true, ..a_set("General", None) };
    let ada = a_set("Ada", None);
    let spark = a_set("Spark", Some(&ada));

    let ordered = library_order(vec![spark, ada, general]);

    let names: Vec<&str> = ordered.iter().map(|set| set.name.as_str()).collect();
    assert_eq!(names, ["General", "Ada", "Spark"]);
}
