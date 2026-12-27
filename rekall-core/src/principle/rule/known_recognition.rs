use rekall_store::repository::equals_ignore_case;

use crate::principle::Recognition;

struct Known {
    language: Option<&'static str>,
    name: &'static str,
    files: &'static [&'static str],
    packages: &'static [&'static str],
}

const fn language(name: &'static str, files: &'static [&'static str]) -> Known {
    Known { language: None, name, files, packages: &[] }
}

const fn framework(language: &'static str, name: &'static str, files: &'static [&'static str], packages: &'static [&'static str]) -> Known {
    Known { language: Some(language), name, files, packages }
}

const KNOWN: [Known; 19] = [
    language("Rust", &["*.rs"]),
    framework("Rust", "Axum", &[], &["axum"]),
    framework("Rust", "SeaORM", &[], &["sea_orm"]),
    framework("Rust", "Tauri", &[], &["tauri"]),
    framework("Rust", "Tokio", &[], &["tokio"]),
    language("TypeScript", &["*.ts", "*.tsx", "*.mts", "*.vue"]),
    framework("TypeScript", "Vue", &["*.vue"], &["vue"]),
    framework("TypeScript", "Pinia", &[], &["pinia"]),
    framework("TypeScript", "Zod", &[], &["zod"]),
    framework("TypeScript", "Vitest", &["*.spec.ts", "*.test.ts"], &["vitest"]),
    language("SQL", &["*.sql", "**/migration/**", "**/migrations/**"]),
    language("JavaScript", &["*.js", "*.jsx", "*.mjs"]),
    language("Python", &["*.py"]),
    language("Java", &["*.java"]),
    language("Go", &["*.go"]),
    language("C#", &["*.cs"]),
    language("Swift", &["*.swift"]),
    language("Dart", &["*.dart"]),
    language("Kotlin", &["*.kt", "*.kts"]),
];

pub fn known_by_name(language: Option<&str>, name: &str) -> Recognition {
    let found = KNOWN.iter().find(|known| equals_ignore_case(known.name, name) && same_language(known.language, language));
    found.map(recognition_of).unwrap_or_default()
}

fn same_language(known: Option<&str>, language: Option<&str>) -> bool {
    match (known, language) {
        (Some(known), Some(language)) => equals_ignore_case(known, language),
        (None, None) => true,
        _ => false,
    }
}

fn recognition_of(known: &Known) -> Recognition {
    let owned = |lines: &[&str]| lines.iter().map(|line| (*line).to_string()).collect();
    Recognition { file_patterns: owned(known.files), package_names: owned(known.packages) }
}

#[cfg(test)]
#[path = "../../../tests/unit/principle/rule/known_recognition_tests.rs"]
mod tests;
