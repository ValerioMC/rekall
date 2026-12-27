use rekall_kernel::Instant;
use rekall_store::TaskStepState;

use super::*;

fn set(name: &str, parent_id: Option<Id>, patterns: Option<&str>, packages: Option<&str>) -> principle_set::Model {
    principle_set::Model {
        id: Id::random(), parent_id, name: name.into(), description: None, general: false,
        file_patterns: patterns.map(str::to_string), package_names: packages.map(str::to_string),
        created_at: Instant::EPOCH, updated_at: Instant::EPOCH,
    }
}

fn library() -> (Vec<principle_set::Model>, Vec<NamedSet>) {
    let typescript = set("TypeScript", None, Some("*.ts\n*.vue"), None);
    let vue = set("Vue", Some(typescript.id), None, Some("vue"));
    let rust = set("Rust", None, Some("*.rs"), None);
    let sets = vec![typescript, vue, rust];
    let followed = sets.iter().map(|set| NamedSet::among(set, &sets)).collect();
    (sets, followed)
}

fn id_of(sets: &[principle_set::Model], name: &str) -> Id {
    sets.iter().find(|set| set.name == name).expect("the library holds it").id
}

fn file(path: &str, text: &str) -> ChangedFile {
    ChangedFile { path: path.into(), text: Some(text.into()) }
}

fn labels(unloaded: &[UnloadedSet]) -> Vec<&str> {
    unloaded.iter().map(|set| set.label.as_str()).collect()
}

fn missing(named: &[&str], files: &[ChangedFile]) -> Vec<UnloadedSet> {
    let (sets, followed) = library();
    let named = named.iter().map(|name| id_of(&sets, name)).collect();
    unloaded_sets(&followed, &sets, &named, files)
}

#[test]
fn a_file_of_a_set_nobody_named_is_missing_its_set_with_the_files_that_touch_it() {
    let files = [file("ui/app.vue", "import { ref } from 'vue'"), file("src/lib.rs", "fn main() {}")];

    let unloaded = missing(&["Rust"], &files);

    assert_eq!(labels(&unloaded), ["TypeScript", "TypeScript/Vue"]);
    assert_eq!(unloaded[1].files, ["ui/app.vue"]);
}

#[test]
fn a_named_framework_counts_for_its_language() {
    assert!(missing(&["Vue"], &[file("ui/app.vue", "import { ref } from 'vue'")]).is_empty());
}

#[test]
fn a_named_language_does_not_count_for_its_framework() {
    let unloaded = missing(&["TypeScript"], &[file("ui/app.vue", "import { ref } from 'vue'")]);

    assert_eq!(labels(&unloaded), ["TypeScript/Vue"]);
}

#[test]
fn a_file_no_followed_set_holds_asks_for_nothing() {
    assert!(missing(&[], &[file("README.md", "vue and rust")]).is_empty());
}

#[test]
fn a_set_the_project_does_not_follow_is_never_missing() {
    let (sets, followed) = library();
    let only_rust: Vec<NamedSet> = followed.into_iter().filter(|set| set.label() == "Rust").collect();

    assert!(unloaded_sets(&only_rust, &sets, &HashSet::new(), &[file("app.vue", "vue")]).is_empty());
}

fn checklist(steps: &[(TaskStepState, bool)]) -> Vec<task_step::Model> {
    let task_id = Id::random();
    let numbered = steps.iter().enumerate();
    numbered
        .map(|(position, (state, starts_session))| {
            let mut step = task_step::Model::new(task_id, format!("Step {position}"), position as i32, Instant::EPOCH);
            step.mark_state(*state);
            step.starts_session = *starts_session;
            step
        })
        .collect()
}

fn ids(steps: &[task_step::Model], positions: &[usize]) -> Vec<Id> {
    positions.iter().map(|position| steps[*position].id).collect()
}

#[test]
fn a_claim_counts_the_names_of_every_step_of_its_own_session() {
    use TaskStepState::{Claimed, Draft, Open, Running};
    let steps = checklist(&[(Claimed, false), (Claimed, true), (Running, false), (Draft, false), (Open, true)]);

    assert_eq!(steps_loading_for(&steps, steps[2].id, false), ids(&steps, &[1, 2]));
}

#[test]
fn a_claim_on_a_flow_counts_every_released_step() {
    use TaskStepState::{Claimed, Draft, Open, Running};
    let steps = checklist(&[(Claimed, false), (Running, false), (Draft, false), (Open, true)]);

    assert_eq!(steps_loading_for(&steps, steps[1].id, true), ids(&steps, &[0, 1, 3]));
}

#[test]
fn the_refusal_names_each_set_three_of_its_files_and_the_call_that_loads_them() {
    let unloaded = [UnloadedSet { label: "TypeScript/Vue".into(), files: ["a", "b", "c", "d", "e"].map(|name| format!("{name}.vue")).to_vec() }];
    let step = checklist(&[(TaskStepState::Running, false)]).remove(0);

    let message = refusal(&unloaded, "task:VG-1", Some(&step)).to_string();

    assert!(message.contains("- TypeScript/Vue: `a.vue`, `b.vue`, `c.vue` and 2 more\n"), "{message}");
    assert!(message.contains("`rekall_load_principles` (`anchors`: `task:VG-1`, `principles`: [\"TypeScript/Vue\"], `step`: `1`)"), "{message}");
    assert!(!message.contains("already claimed"), "{message}");
}

#[test]
fn a_claimed_step_is_moved_back_to_running_before_it_can_load() {
    let unloaded = [UnloadedSet { label: "Rust".into(), files: vec!["a.rs".into()] }];
    let step = checklist(&[(TaskStepState::Claimed, false)]).remove(0);

    let message = refusal(&unloaded, "task:VG-1", Some(&step)).to_string();

    assert!(message.contains("move it back to `running`"), "{message}");
}
