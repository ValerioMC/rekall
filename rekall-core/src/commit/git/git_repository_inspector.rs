use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use rekall_kernel::jstr;

use super::{HunkHeader, RepositoryStatus, run};
use super::git_command::COMMAND_TIMEOUT;

/// Read-only questions about a folder: is it a repository, which branch is checked out, who
/// would git commit as (what `git config` resolves inside the folder), where its `origin` points.
#[derive(Clone, Copy, Debug, Default)]
pub struct GitRepositoryInspector;

impl GitRepositoryInspector {
    pub async fn is_repository(&self, folder: Option<&str>) -> bool {
        self.inspect(folder).await.repository
    }

    /// The URL of the folder's `origin` remote; none when it has no such remote or is no repository.
    pub async fn origin_url(&self, folder: &Path) -> Option<String> {
        answer(folder, &["config", "--get", "remote.origin.url"]).await
    }

    /// The commit `HEAD` points at; none when the folder is no repository or has no commit yet.
    pub async fn head(&self, folder: &Path) -> Option<String> {
        answer(folder, &["rev-parse", "HEAD"]).await
    }

    /// How many commits `HEAD` has that `commit` does not; none when git does not know `commit`.
    pub async fn commits_since(&self, folder: &Path, commit: &str) -> Option<u32> {
        answer(folder, &["rev-list", "--count", &format!("{commit}..HEAD")]).await?.parse().ok()
    }

    /// The hunks by which `files` in the working tree differ from `commit`, uncommitted edits
    /// included, with paths relative to `folder`; none when git cannot compare them.
    pub async fn hunks_since(&self, folder: &Path, commit: &str, files: &[String]) -> Option<BTreeMap<String, Vec<HunkHeader>>> {
        let mut arguments = vec!["diff", "--relative", "--no-color", "--no-ext-diff", "--src-prefix=a/", "--dst-prefix=b/", "-U0", commit, "--"];
        arguments.extend(files.iter().map(String::as_str));
        match run(folder, &arguments, None, COMMAND_TIMEOUT).await {
            Ok(result) if result.ok() => Some(HunkHeader::parse_by_file(&result.stdout)),
            _ => None,
        }
    }

    /// Whether `files` read in the working tree exactly as at `HEAD`: nothing edited, staged or
    /// untracked among them. None when git cannot tell.
    pub async fn files_match_head(&self, folder: &Path, files: &[String]) -> Option<bool> {
        let mut arguments = vec!["status", "--porcelain", "--untracked-files=all", "--"];
        arguments.extend(files.iter().map(String::as_str));
        match run(folder, &arguments, None, COMMAND_TIMEOUT).await {
            Ok(result) if result.ok() => Some(jstr::is_blank(&result.stdout)),
            _ => None,
        }
    }

    pub async fn inspect(&self, folder: Option<&str>) -> RepositoryStatus {
        let Some(folder) = folder.filter(|f| !jstr::is_blank(f)) else {
            return RepositoryStatus::unset();
        };
        let path = jstr::strip(folder);
        let repo_folder = PathBuf::from(path);
        if !repo_folder.is_dir() {
            return RepositoryStatus::missing(path);
        }
        let inside = match run(&repo_folder, &["rev-parse", "--is-inside-work-tree"], None, COMMAND_TIMEOUT).await {
            Ok(inside) => inside,
            Err(_) => return RepositoryStatus::not_a_repository(path),
        };
        if !inside.ok() || inside.output() != "true" {
            return RepositoryStatus::not_a_repository(path);
        }
        RepositoryStatus {
            folder: Some(path.to_string()),
            exists: true,
            repository: true,
            branch: answer(&repo_folder, &["symbolic-ref", "--short", "-q", "HEAD"]).await,
            user_name: answer(&repo_folder, &["config", "--get", "user.name"]).await,
            user_email: answer(&repo_folder, &["config", "--get", "user.email"]).await,
        }
    }
}

async fn answer(folder: &Path, arguments: &[&str]) -> Option<String> {
    match run(folder, arguments, None, COMMAND_TIMEOUT).await {
        Ok(result) if result.ok() && !jstr::is_blank(result.output()) => Some(result.output().to_string()),
        _ => None,
    }
}
