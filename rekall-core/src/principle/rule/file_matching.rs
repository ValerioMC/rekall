use rekall_kernel::Id;
use rekall_store::principle_set;
use tracing::warn;

use crate::principle::rule::recognition_rules::file_pattern;
use crate::principle::Recognition;

pub fn sets_holding(sets: &[principle_set::Model], path: &str, text: Option<&str>) -> Vec<Id> {
    sets.iter().filter(|set| !set.general && holds(sets, set, path, text)).map(|set| set.id).collect()
}

fn holds(sets: &[principle_set::Model], set: &principle_set::Model, path: &str, text: Option<&str>) -> bool {
    let Some(parent_id) = set.parent_id else {
        return language_holds(set, path);
    };
    let language = sets.iter().find(|other| other.id == parent_id);
    language.is_none_or(|language| language_holds(language, path)) && framework_holds(set, path, text)
}

fn language_holds(language: &principle_set::Model, path: &str) -> bool {
    let patterns = Recognition::of(language).file_patterns;
    patterns.is_empty() || matches_any(&patterns, path)
}

fn framework_holds(framework: &principle_set::Model, path: &str, text: Option<&str>) -> bool {
    let known = Recognition::of(framework);
    if known == Recognition::default() {
        return true;
    }
    matches_any(&known.file_patterns, path) || text.is_some_and(|text| known.package_names.iter().any(|package| names_word(text, package)))
}

fn matches_any(patterns: &[String], path: &str) -> bool {
    patterns.iter().any(|pattern| matches(pattern, path))
}

fn matches(pattern: &str, path: &str) -> bool {
    let target = if pattern.contains('/') { path } else { file_name_of(path) };
    match file_pattern(pattern) {
        Ok(matcher) => matcher.is_match(target),
        Err(failure) => {
            warn!(%failure, pattern, "Skipped a stored file pattern");
            false
        }
    }
}

fn file_name_of(path: &str) -> &str {
    path.rsplit('/').next().unwrap_or(path)
}

fn names_word(text: &str, word: &str) -> bool {
    let joins = |found: Option<char>| found.is_some_and(|character| character.is_alphanumeric() || character == '_');
    text.match_indices(word).any(|(at, _)| !joins(text[..at].chars().next_back()) && !joins(text[at + word.len()..].chars().next()))
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/rule/file_matching_tests.rs"]
mod tests;
