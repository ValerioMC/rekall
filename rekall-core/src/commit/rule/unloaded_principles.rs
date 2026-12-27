use std::collections::HashSet;

use rekall_kernel::{Id, RekallError};
use rekall_store::{principle_set, task_step};

use crate::commit::model::changed_file::ChangedFile;
use crate::commit::model::unloaded_set::UnloadedSet;
use crate::principle::{sets_holding, with_languages, NamedSet};
use crate::step::session_of;

const FILES_SHOWN: usize = 3;

pub(in crate::commit) fn steps_loading_for(steps: &[task_step::Model], step_id: Id, is_flow: bool) -> Vec<Id> {
    let checklist: Vec<task_step::Model> = steps.iter().filter(|step| !step.state.draft()).cloned().collect();
    let loading = if is_flow { checklist.as_slice() } else { session_of(&checklist, step_id) };
    loading.iter().map(|step| step.id).collect()
}

pub(in crate::commit) fn unloaded_sets(
    followed: &[NamedSet],
    sets: &[principle_set::Model],
    named: &HashSet<Id>,
    files: &[ChangedFile],
) -> Vec<UnloadedSet> {
    let loaded = with_languages(sets, named);
    let held: Vec<(&ChangedFile, Vec<Id>)> =
        files.iter().map(|file| (file, sets_holding(sets, &file.path, file.text.as_deref()))).collect();
    followed
        .iter()
        .filter(|set| !loaded.contains(&set.id))
        .filter_map(|set| {
            let files: Vec<String> = held.iter().filter(|(_, holding)| holding.contains(&set.id)).map(|(file, _)| file.path.clone()).collect();
            (!files.is_empty()).then(|| UnloadedSet { label: set.label(), files })
        })
        .collect()
}

pub(in crate::commit) fn refusal(unloaded: &[UnloadedSet], task_anchor: &str, step: Option<&task_step::Model>) -> RekallError {
    let lines: String = unloaded.iter().map(|set| format!("- {}: {}\n", set.label, shown(&set.files))).collect();
    let names: Vec<&str> = unloaded.iter().map(|set| set.label.as_str()).collect();
    let claimed = step.is_some_and(|step| step.state.complete());
    let first = if claimed { "The step is already claimed: move it back to `running` with `rekall_step` first. " } else { "" };
    let step = step.map(|step| format!(", `step`: `{}`", step.position + 1)).unwrap_or_default();
    RekallError::conflict(format!(
        "Claim refused: these changes belong to languages or frameworks whose principles were never loaded.\n\n{lines}\n\
         {first}Load them with `rekall_load_principles` (`anchors`: `{task_anchor}`, `principles`: [\"{}\"]{step}), check the changes \
         against them, then claim again. Nothing was claimed or committed.",
        names.join("\", \"")
    ))
}

fn shown(files: &[String]) -> String {
    let named: Vec<String> = files.iter().take(FILES_SHOWN).map(|file| format!("`{file}`")).collect();
    let more = match files.len().saturating_sub(FILES_SHOWN) {
        0 => String::new(),
        others => format!(" and {others} more"),
    };
    format!("{}{more}", named.join(", "))
}

#[cfg(test)]
#[path = "../../../tests/unit/commit/rule/unloaded_principles_tests.rs"]
mod tests;
