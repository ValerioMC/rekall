use std::fs::{self, File};
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};

use rekall_core::token::antigravity_session_key;

use super::SessionFiles;

/// Discovers Antigravity CLI transcripts stored under `<cli_home>/brain/<conversation-id>/.system_generated/logs/transcript.jsonl`.
pub(super) fn transcripts_in(cli_home: &Path) -> io::Result<Vec<SessionFiles>> {
    let brain = cli_home.join("brain");
    let entries = match fs::read_dir(&brain) {
        Ok(entries) => entries,
        Err(failure) if failure.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(failure) => return Err(failure),
    };
    let mut sessions = Vec::new();
    for entry in entries {
        let entry = entry?;
        if !entry.file_type()?.is_dir() {
            continue;
        }
        let Some(id) = entry.file_name().to_str().filter(|name| !name.is_empty()).map(String::from) else {
            continue;
        };
        let path: PathBuf = entry.path().join(".system_generated/logs/transcript.jsonl");
        let Ok(file) = File::open(&path) else {
            continue;
        };
        let Ok(metadata) = file.metadata() else {
            continue;
        };
        sessions.push(SessionFiles {
            session_id: antigravity_session_key(&id),
            main: path,
            subagents: Vec::new(),
            bytes: metadata.len(),
        });
    }
    sessions.sort_by(|left, right| right.bytes.cmp(&left.bytes));
    Ok(sessions)
}
