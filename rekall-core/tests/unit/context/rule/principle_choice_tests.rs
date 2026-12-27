use std::collections::HashSet;

use rekall_kernel::{Id, Instant};
use rekall_store::{principle_set, task_step, TaskStepState};

use super::*;
use crate::context::{CarriedPrinciples, ContextRenderer, NamedBy};
use crate::principle::{PrincipleGroupView, PrincipleOrigin, PrincipleView};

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

fn counted(steps: &[task_step::Model], positions: &[usize]) -> Option<Vec<Id>> {
    Some(positions.iter().map(|position| steps[*position].id).collect())
}

#[test]
fn only_a_work_session_on_a_project_that_commits_is_narrowed() {
    assert!(narrows(SessionPurpose::Work, true));
    assert!(!narrows(SessionPurpose::Work, false));
    assert!(!narrows(SessionPurpose::Everything, true));
    assert!(!narrows(SessionPurpose::NoCode, true));
}

#[test]
fn a_checklist_counts_the_steps_of_the_session_that_holds_the_first_unfinished_one() {
    use TaskStepState::{Claimed, Done, Draft, Open};
    let steps = checklist(&[(Done, false), (Claimed, false), (Claimed, true), (Open, false), (Open, true), (Draft, false)]);

    assert_eq!(steps_counting(&steps, false), counted(&steps, &[2, 3]));
}

#[test]
fn a_checklist_with_nothing_left_to_do_counts_no_step() {
    let steps = checklist(&[(TaskStepState::Claimed, false)]);

    assert_eq!(steps_counting(&steps, false), Some(Vec::new()));
}

#[test]
fn a_flow_counts_every_step_that_is_not_finished() {
    use TaskStepState::{Done, Draft, Open, Running};
    let steps = checklist(&[(Done, false), (Running, false), (Open, true), (Draft, false)]);

    assert_eq!(steps_counting(&steps, true), counted(&steps, &[1, 2]));
}

#[test]
fn a_task_with_no_released_step_counts_its_own_names() {
    assert_eq!(steps_counting(&[], false), None);
    assert_eq!(steps_counting(&checklist(&[(TaskStepState::Draft, false)]), false), None);
}

struct Library {
    sets: Vec<principle_set::Model>,
    groups: Vec<PrincipleGroupView>,
}

impl Library {
    fn id(&self, name: &str) -> Id {
        self.sets.iter().find(|set| set.name == name).expect("the set was built below").id
    }

    fn block(&self, named: &[&str]) -> String {
        let mut principles = CarriedPrinciples::Whole(self.groups.clone());
        principles.narrow(&self.names(named));
        ContextRenderer.render_principles(&principles)
    }

    fn names(&self, named: &[&str]) -> NamedPrinciples {
        let named: HashSet<Id> = named.iter().map(|name| self.id(name)).collect();
        NamedPrinciples { named, sets: self.sets.clone(), by: NamedBy::Task }
    }
}

fn set(name: &str, parent_id: Option<Id>, patterns: Option<&str>, packages: Option<&str>) -> principle_set::Model {
    principle_set::Model {
        id: Id::random(), parent_id, name: name.into(), description: None, general: false,
        file_patterns: patterns.map(str::to_string), package_names: packages.map(str::to_string),
        created_at: Instant::EPOCH, updated_at: Instant::EPOCH,
    }
}

fn group(origin: PrincipleOrigin, title: &str) -> PrincipleGroupView {
    let principle = PrincipleView {
        id: Id::random(), topic_id: Id::random(), topic: "Errors".into(), title: title.into(), body_markdown: format!("Body of {title}."),
        created_at: Instant::EPOCH, updated_at: Instant::EPOCH,
    };
    PrincipleGroupView { origin, principles: vec![principle] }
}

fn library() -> Library {
    let rust = set("Rust", None, Some("*.rs"), None);
    let axum = set("Axum", Some(rust.id), None, Some("axum"));
    let typescript = set("TypeScript", None, Some("*.ts\n*.vue"), None);
    let vue = set("Vue", Some(typescript.id), Some("*.vue"), Some("vue"));
    let origin = |of: &principle_set::Model, language: Option<&str>, general: bool| PrincipleOrigin::Set {
        id: of.id, name: of.name.clone(), language: language.map(str::to_string), general, adopted: true,
    };
    let general = set("General", None, None, None);
    let groups = vec![
        group(origin(&general, None, true), "Name it well"),
        group(origin(&rust, None, false), "Return failures"),
        group(origin(&axum, Some("Rust"), false), "Keep handlers thin"),
        group(origin(&typescript, None, false), "Type the data"),
        group(origin(&vue, Some("TypeScript"), false), "Declare props"),
        group(PrincipleOrigin::Project, "Ours"),
    ];
    Library { sets: vec![general, rust, axum, typescript, vue], groups }
}

#[test]
fn a_named_framework_loads_with_its_language_beside_general_and_the_projects_own() {
    let block = library().block(&["Axum"]);

    assert!(block.contains("<principles count=\"4\" of=\"6\">"), "{block}");
    for loaded in ["Body of Name it well.", "Body of Return failures.", "Body of Keep handlers thin.", "Body of Ours."] {
        assert!(block.contains(loaded), "{block}");
    }
    assert!(!block.contains("Body of Declare props."), "{block}");
    assert!(block.contains("not named as touching them. Load a set with `rekall_load_principles`"), "{block}");
    assert!(block.contains("- TypeScript: 1 principle; files `*.ts`, `*.vue`\n"), "{block}");
    assert!(block.contains("- TypeScript/Vue: 1 principle; files `*.vue`; packages `vue`\n"), "{block}");
}

#[test]
fn work_that_nothing_names_is_told_to_read_it_first() {
    let block = library().block(&[]);

    assert!(block.contains("<principles count=\"2\" of=\"6\">"), "{block}");
    assert!(block.contains("read the work first and load what it touches"), "{block}");
    assert!(block.contains("- Rust/Axum: 1 principle; packages `axum`\n"), "{block}");
}

#[test]
fn nothing_is_listed_when_every_set_is_loaded() {
    let block = library().block(&["Axum", "Vue"]);

    assert!(block.contains("<principles count=\"6\" of=\"6\">"), "{block}");
    assert!(!block.contains("<not-loaded>"), "{block}");
}

#[test]
fn the_project_record_takes_the_names_of_every_task_loaded_beside_it() {
    let library = library();
    let project = |principles| ContextRecord { kind: "Project".into(), anchor: "project:vega".into(), principles, ..Default::default() };
    let task = |named: &[&str]| ContextRecord {
        kind: "Task".into(),
        references: vec![project(CarriedPrinciples::Whole(library.groups.clone()))],
        named_principles: Some(library.names(named)),
        ..Default::default()
    };
    let mut records = vec![project(CarriedPrinciples::Whole(library.groups.clone())), task(&["Axum"]), task(&["Vue"])];

    choose_principles(&mut records);

    for principles in [&records[0].principles, &records[1].references[0].principles] {
        let block = ContextRenderer.render_principles(principles);
        assert!(block.contains("<principles count=\"6\" of=\"6\">"), "{block}");
    }
}

#[test]
fn a_record_loaded_without_a_named_task_keeps_everything() {
    let library = library();
    let mut records =
        vec![ContextRecord { kind: "Project".into(), principles: CarriedPrinciples::Whole(library.groups.clone()), ..Default::default() }];

    choose_principles(&mut records);

    assert_eq!(records[0].principles, CarriedPrinciples::Whole(library.groups));
}
