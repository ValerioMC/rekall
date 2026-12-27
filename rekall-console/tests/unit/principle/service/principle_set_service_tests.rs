use rekall_store::principle_set::{DESCRIPTION_MAX_CHARACTERS, NAME_MAX_CHARACTERS};

use super::*;
use crate::principle::fixtures::{announced, set_command, Fixture};
use crate::principle::PrincipleCommand;

#[tokio::test]
async fn a_set_is_stored_stripped_and_a_blank_description_as_none() {
    let fixture = Fixture::new().await;

    let set = fixture.sets.create(PrincipleSetCommand { description: Some("  ".into()), ..set_command("  Rust application ") }).await.unwrap();

    assert_eq!((set.name.as_str(), set.description), ("Rust application", None));
}

#[tokio::test]
async fn a_blank_name_or_a_text_over_its_cap_is_a_client_mistake() {
    let fixture = Fixture::new().await;
    let long_name = "n".repeat(NAME_MAX_CHARACTERS + 1);
    let long_description = PrincipleSetCommand { description: Some("d".repeat(DESCRIPTION_MAX_CHARACTERS + 1)), ..set_command("Rust") };

    for refused in [set_command("  "), set_command(&long_name), long_description] {
        assert!(fixture.sets.create(refused).await.unwrap_err().is_illegal_argument());
    }
    assert!(fixture.languages().await.is_empty());
}

#[tokio::test]
async fn a_name_already_used_is_refused_whatever_its_case_and_is_named() {
    let fixture = Fixture::new().await;
    fixture.set("Rust application").await;
    let other = fixture.set("Vue console").await;

    let created = fixture.sets.create(set_command("RUST APPLICATION")).await.unwrap_err();
    let renamed = fixture.sets.update(other.id, set_command("rust application")).await.unwrap_err();

    for failure in [created, renamed] {
        assert!(failure.to_string().contains("'Rust application'"), "{failure}");
        assert!(matches!(failure, RekallError::Conflict(_)), "{failure}");
    }
}

#[tokio::test]
async fn a_change_keeps_what_it_leaves_out_and_may_recase_its_own_name() {
    let fixture = Fixture::new().await;
    let set = fixture.sets.create(PrincipleSetCommand { description: Some("Services.".into()), ..set_command("rust") }).await.unwrap();

    let renamed = fixture.sets.update(set.id, set_command("Rust")).await.unwrap();

    assert_eq!((renamed.name.as_str(), renamed.description.as_deref()), ("Rust", Some("Services.")));
}

#[tokio::test]
async fn the_library_lists_sets_by_name_whatever_order_they_were_created_in() {
    let fixture = Fixture::new().await;
    fixture.set("Vue console").await;
    fixture.set("rust application").await;

    let library = fixture.languages().await;

    let names: Vec<&str> = library.iter().map(|set| set.name.as_str()).collect();
    assert_eq!(names, ["rust application", "Vue console"]);
}

#[tokio::test]
async fn the_library_says_which_projects_use_a_set_and_each_principle() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust application").await;
    let modules = fixture.shared(set.id, "How to divide modules").await;
    fixture.shared(set.id, "How to define a method").await;
    fixture.choose(fixture.orion, &[], &[modules.id]).await;
    fixture.choose(fixture.vega, &[set.id], &[]).await;

    let library = fixture.languages().await;

    let vega = PrincipleUseView { project_id: fixture.vega, project_title: "Vega".into(), adopts_set: true };
    let orion = PrincipleUseView { project_id: fixture.orion, project_title: "Orion".into(), adopts_set: false };
    assert_eq!(library[0].used_by, [vega.clone(), orion.clone()]);
    assert_eq!(library[0].principles[0].used_by, [vega.clone(), orion]);
    assert_eq!(library[0].principles[1].used_by, [vega]);
}

#[tokio::test]
async fn deleting_a_set_in_use_takes_it_from_the_projects() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust application").await;
    fixture.shared(set.id, "How to divide modules").await;
    fixture.choose(fixture.vega, &[set.id], &[]).await;

    fixture.sets.delete(set.id).await.unwrap();

    assert!(fixture.languages().await.is_empty());
    assert!(fixture.adoption.of_project(fixture.vega).await.unwrap().groups.is_empty());
}

#[tokio::test]
async fn an_unknown_set_is_not_found() {
    let fixture = Fixture::new().await;

    assert!(matches!(fixture.sets.update(Id::random(), set_command("Rust")).await.unwrap_err(), RekallError::NotFound(_)));
    assert!(matches!(fixture.sets.delete(Id::random()).await.unwrap_err(), RekallError::NotFound(_)));
}

#[tokio::test]
async fn every_write_announces_that_the_library_changed() {
    let fixture = Fixture::new().await;
    let mut events = fixture.listen();

    let set = fixture.set("Rust").await;
    fixture.sets.update(set.id, set_command("Rust application")).await.unwrap();
    fixture.sets.update(set.id, set_command("Rust application")).await.unwrap();
    fixture.sets.delete(set.id).await.unwrap();

    assert_eq!(announced(&mut events), [None, None, None], "a change that changes nothing says nothing");
}

#[tokio::test]
async fn a_framework_belongs_to_a_language_and_its_name_is_free_in_another() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let java = fixture.set("Java").await;
    let rest = fixture.framework(rust.id, "REST interface").await;

    let elsewhere = fixture.framework(java.id, "REST interface").await;
    let again = PrincipleSetCommand { parent_id: Some(rust.id), ..set_command("rest INTERFACE") };
    let taken = fixture.sets.create(again).await.unwrap_err();
    let under_framework = PrincipleSetCommand { parent_id: Some(rest.id), ..set_command("Axum") };
    let nested = fixture.sets.create(under_framework).await.unwrap_err();
    let nowhere = PrincipleSetCommand { parent_id: Some(Id::random()), ..set_command("Axum") };

    assert_eq!((rest.parent_id, elsewhere.parent_id), (Some(rust.id), Some(java.id)));
    assert!(matches!(&taken, RekallError::Conflict(message) if message.contains("A framework named 'REST interface'")), "{taken}");
    assert!(nested.is_illegal_argument(), "{nested}");
    assert!(matches!(fixture.sets.create(nowhere).await.unwrap_err(), RekallError::NotFound(_)));
}

#[tokio::test]
async fn a_set_moves_under_a_language_and_back() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let tauri = fixture.set("Tauri").await;
    fixture.choose(fixture.vega, &[tauri.id], &[]).await;
    let mut events = fixture.listen();

    let moved = fixture.sets.move_under(tauri.id, Some(rust.id)).await.unwrap();
    fixture.sets.move_under(tauri.id, Some(rust.id)).await.unwrap();
    let back = fixture.sets.move_under(tauri.id, None).await.unwrap();

    assert_eq!((moved.parent_id, back.parent_id), (Some(rust.id), None));
    assert_eq!(fixture.adoption.of_project(fixture.vega).await.unwrap().set_ids, [tauri.id]);
    assert_eq!(announced(&mut events), [None, None]);
}

#[tokio::test]
async fn a_move_that_would_break_the_two_levels_is_refused() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let java = fixture.set("Java").await;
    let tauri = fixture.framework(rust.id, "Tauri").await;
    fixture.framework(java.id, "tauri").await;

    let itself = fixture.sets.move_under(rust.id, Some(rust.id)).await.unwrap_err();
    let under_framework = fixture.sets.move_under(java.id, Some(tauri.id)).await.unwrap_err();
    let holding = fixture.sets.move_under(rust.id, Some(java.id)).await.unwrap_err();
    let taken = fixture.sets.move_under(tauri.id, Some(java.id)).await.unwrap_err();

    assert!(itself.is_illegal_argument() && under_framework.is_illegal_argument(), "{itself} {under_framework}");
    assert!(matches!(&holding, RekallError::Conflict(message) if message.contains("Tauri")), "{holding}");
    assert!(matches!(taken, RekallError::Conflict(_)), "{taken}");
}

#[tokio::test]
async fn a_language_that_holds_frameworks_cannot_be_deleted() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let tauri = fixture.framework(rust.id, "Tauri").await;
    let rest = fixture.framework(rust.id, "REST interface").await;

    let refused = fixture.sets.delete(rust.id).await.unwrap_err();
    fixture.sets.delete(tauri.id).await.unwrap();
    fixture.sets.delete(rest.id).await.unwrap();
    fixture.sets.delete(rust.id).await.unwrap();

    let expected = "'Rust' still holds 2 frameworks: REST interface, Tauri. Move or delete them first.";
    assert!(matches!(&refused, RekallError::Conflict(message) if message == expected), "{refused}");
}

#[tokio::test]
async fn a_project_that_leaves_a_principle_out_is_listed_there_and_not_as_using_it() {
    let fixture = Fixture::new().await;
    let set = fixture.set("Rust").await;
    let modules = fixture.shared(set.id, "How to divide modules").await;
    fixture.leave_out(fixture.vega, &[set.id], &[modules.id]).await;

    let library = fixture.languages().await;

    let vega = PrincipleUseView { project_id: fixture.vega, project_title: "Vega".into(), adopts_set: true };
    assert_eq!(library[0].principles[0].left_out_by, std::slice::from_ref(&vega));
    assert!(library[0].principles[0].used_by.is_empty());
    assert_eq!(library[0].used_by, [vega]);
}

#[tokio::test]
async fn a_project_stays_listed_as_leaving_out_a_principle_moved_to_a_set_it_does_not_take() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let java = fixture.set("Java").await;
    let modules = fixture.shared(rust.id, "How to divide modules").await;
    fixture.leave_out(fixture.vega, &[rust.id], &[modules.id]).await;

    let command = PrincipleCommand { set_id: Some(java.id), ..Default::default() };
    fixture.principles.update(modules.id, command).await.unwrap();

    let library = fixture.languages().await;
    let moved = &library.iter().find(|set| set.id == java.id).unwrap().principles[0];
    let vega = PrincipleUseView { project_id: fixture.vega, project_title: "Vega".into(), adopts_set: false };
    assert_eq!(moved.left_out_by, [vega]);
}

#[tokio::test]
async fn general_is_listed_first_and_only_its_description_changes() {
    let fixture = Fixture::new().await;
    fixture.set("Ada").await;
    let general = fixture.general().await;

    let described = PrincipleSetCommand { description: Some("For all code.".into()), ..set_command("General") };
    let updated = fixture.sets.update(general.id, described).await.unwrap();
    let renamed = fixture.sets.update(general.id, set_command("Common")).await.unwrap_err();

    assert_eq!((updated.name.as_str(), updated.description.as_deref(), updated.general), ("General", Some("For all code."), true));
    assert!(matches!(&renamed, RekallError::Conflict(message) if message.contains("Change its description instead")), "{renamed}");
    let library = fixture.sets.list().await.unwrap();
    let names: Vec<(&str, bool)> = library.iter().map(|set| (set.name.as_str(), set.general)).collect();
    assert_eq!(names, [("General", true), ("Ada", false)]);
}

#[tokio::test]
async fn general_is_neither_deleted_nor_moved() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let general = fixture.general().await;

    let deleted = fixture.sets.delete(general.id).await.unwrap_err();
    let moved = fixture.sets.move_under(general.id, Some(rust.id)).await.unwrap_err();

    assert!(matches!(&deleted, RekallError::Conflict(message) if message.contains("stop following it")), "{deleted}");
    assert!(matches!(&moved, RekallError::Conflict(message) if message.contains("Move single principles")), "{moved}");
    assert_eq!(fixture.general().await, general);
}

#[tokio::test]
async fn general_takes_no_framework_created_or_moved() {
    let fixture = Fixture::new().await;
    let general = fixture.general().await;
    let tauri = fixture.set("Tauri").await;

    let created = fixture.sets.create(PrincipleSetCommand { parent_id: Some(general.id), ..set_command("Axum") }).await.unwrap_err();
    let moved = fixture.sets.move_under(tauri.id, Some(general.id)).await.unwrap_err();

    for refused in [created, moved] {
        assert!(refused.is_illegal_argument() && refused.to_string().contains("Choose the language"), "{refused}");
    }
}

#[tokio::test]
async fn a_second_general_is_refused_by_name() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;

    let created = fixture.sets.create(set_command("general")).await.unwrap_err();
    let renamed = fixture.sets.update(rust.id, set_command("GENERAL")).await.unwrap_err();

    for refused in [created, renamed] {
        assert!(matches!(&refused, RekallError::Conflict(message) if message.contains("choose another name")), "{refused}");
    }
}

fn lines(lines: &[&str]) -> Option<Vec<String>> {
    Some(lines.iter().map(|line| (*line).to_string()).collect())
}

#[tokio::test]
async fn a_new_set_takes_what_its_name_is_known_for_unless_the_lists_are_given() {
    let fixture = Fixture::new().await;

    let rust = fixture.set("Rust").await;
    let axum = fixture.framework(rust.id, "Axum").await;
    let unknown = fixture.set("Fortran").await;
    let given = PrincipleSetCommand { file_patterns: lines(&[" *.py3 ", ""]), ..set_command("Python") };
    let python = fixture.sets.create(given).await.unwrap();
    let cleared = fixture.sets.create(PrincipleSetCommand { file_patterns: lines(&[]), ..set_command("Go") }).await.unwrap();

    assert_eq!((rust.file_patterns, rust.package_names.len()), (vec!["*.rs".to_string()], 0));
    assert_eq!((axum.file_patterns.len(), axum.package_names), (0, vec!["axum".to_string()]));
    assert_eq!((unknown.file_patterns.len(), unknown.package_names.len()), (0, 0));
    assert_eq!((python.file_patterns, cleared.file_patterns.len()), (vec!["*.py3".to_string()], 0));
}

#[tokio::test]
async fn a_change_keeps_a_list_left_out_and_an_empty_one_clears_it() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let axum = fixture.framework(rust.id, "Axum").await;

    let kept = fixture.sets.update(axum.id, PrincipleSetCommand { file_patterns: lines(&["**/routes/**"]), ..Default::default() }).await.unwrap();
    let cleared = fixture.sets.update(axum.id, PrincipleSetCommand { package_names: lines(&[]), ..Default::default() }).await.unwrap();

    assert_eq!((kept.file_patterns, kept.package_names), (vec!["**/routes/**".to_string()], vec!["axum".to_string()]));
    assert_eq!((cleared.file_patterns, cleared.package_names.len()), (vec!["**/routes/**".to_string()], 0));
}

#[tokio::test]
async fn an_unreadable_pattern_packages_on_a_language_and_lists_on_general_are_refused() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let general = fixture.general().await;

    let unreadable = PrincipleSetCommand { file_patterns: lines(&["src/["]), ..Default::default() };
    let packaged = PrincipleSetCommand { package_names: lines(&["serde"]), ..Default::default() };
    let patterned = PrincipleSetCommand { file_patterns: lines(&["*.rs"]), ..Default::default() };
    let refusals = [
        fixture.sets.update(rust.id, unreadable).await.unwrap_err(),
        fixture.sets.update(rust.id, packaged.clone()).await.unwrap_err(),
        fixture.sets.update(general.id, patterned).await.unwrap_err(),
        fixture.sets.create(PrincipleSetCommand { package_names: packaged.package_names, ..set_command("Java") }).await.unwrap_err(),
    ];

    for refused in &refusals {
        assert!(refused.is_illegal_argument(), "{refused}");
    }
    assert!(refusals[0].to_string().contains("'src/['"), "{}", refusals[0]);
    assert_eq!(fixture.languages().await.len(), 1);
}

#[tokio::test]
async fn a_framework_that_becomes_a_language_drops_its_package_names() {
    let fixture = Fixture::new().await;
    let rust = fixture.set("Rust").await;
    let axum = fixture.framework(rust.id, "Axum").await;

    let moved = fixture.sets.move_under(axum.id, None).await.unwrap();

    assert_eq!((moved.parent_id, moved.package_names.len()), (None, 0));
}
