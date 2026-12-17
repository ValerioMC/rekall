use std::collections::HashMap;
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};

use axum::body::Bytes;
use cap_fs_ext::{DirExt, FollowSymlinks, MetadataExt, OpenOptionsFollowExt, OpenOptionsSyncExt};
use cap_std::ambient_authority;
use cap_std::fs::{Dir, FileType, OpenOptions, ReadDir};
use rekall_core::preview::PreviewComment;
use rekall_kernel::{Id, InternalFailure, RekallError, Result};

const ENTRY: &str = "index.html";
const COMMENTS_FILE: &str = "comments.md";
const APPROVED_DIR: &str = "approved";
const MAX_FILES: usize = 256;
const MAX_BYTES: usize = 32 * 1024 * 1024;

#[derive(Debug)]
pub struct MockupPaths {
    root: Dir,
    relative_draft: PathBuf,
    draft: PathBuf,
    shared: PathBuf,
}

impl MockupPaths {
    pub fn prepare(data_root: &Path, project_id: Id, task_id: Id) -> Result<Self> {
        let data_root =
            std::path::absolute(data_root).map_err(|error| io_failure(data_root, error))?;
        let root = Dir::open_ambient_dir(&data_root, ambient_authority())
            .map_err(|error| io_failure(&data_root, error))?;
        let project_path = Path::new("previews").join(project_id.to_string());
        let project = open_directories(&root, &project_path, DirectoryMode::Create)?;
        open_directories(&project, Path::new("shared"), DirectoryMode::Create)?;

        let task_draft = Path::new("tasks").join(task_id.to_string()).join("draft");
        open_directories(&project, &task_draft, DirectoryMode::Create)?;
        let relative_draft = project_path.join(task_draft);
        Ok(Self {
            root,
            draft: data_root.join(&relative_draft),
            shared: data_root.join(project_path).join("shared"),
            relative_draft,
        })
    }

    pub fn draft(&self) -> &Path {
        &self.draft
    }

    pub fn shared(&self) -> &Path {
        &self.shared
    }

    pub fn load(&self) -> Result<MockupSnapshot> {
        let draft = open_directories(&self.root, &self.relative_draft, DirectoryMode::Read)?;
        BundleReader::load(draft)
    }

    /// Appends one accepted review comment to `previews/<project-id>/tasks/<task-id>/comments.md`.
    pub fn append_comment(
        data_root: &Path,
        project_id: Id,
        task_id: Id,
        revision: Id,
        comment: &PreviewComment,
    ) -> Result<()> {
        let task_dir = task_directory(data_root, project_id, task_id)?;
        let path = task_dir.join(COMMENTS_FILE);
        let mut file = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&path)
            .map_err(|error| io_failure(&path, error))?;
        let selector = comment.element.selector.trim();
        let tag = comment.element.tag.trim();
        let header = if tag.is_empty() {
            format!("## Revision {revision} — `{selector}`\n\n")
        } else {
            format!("## Revision {revision} — `{selector}` ({tag})\n\n")
        };
        file.write_all(header.as_bytes())
            .and_then(|()| file.write_all(comment.comment.trim().as_bytes()))
            .and_then(|()| file.write_all(b"\n\n"))
            .and_then(|()| file.flush())
            .map_err(|error| io_failure(&path, error))
    }

    /// Writes the published snapshot and `comments.md` (when present) to `approved/`, replacing an earlier approval.
    pub fn write_approved(
        data_root: &Path,
        project_id: Id,
        task_id: Id,
        snapshot: &MockupSnapshot,
    ) -> Result<PathBuf> {
        let task_dir = task_directory(data_root, project_id, task_id)?;
        let approved = task_dir.join(APPROVED_DIR);
        let staging = task_dir.join(format!("{APPROVED_DIR}.tmp.{}", Id::random()));
        std::fs::create_dir_all(&staging).map_err(|error| io_failure(&staging, error))?;

        let write_result = write_snapshot_files(&staging, &task_dir, snapshot);
        if let Err(error) = write_result {
            rekall_kernel::cleanup::remove_dir_all(&staging);
            return Err(error);
        }

        if approved.exists() {
            std::fs::remove_dir_all(&approved).map_err(|error| {
                rekall_kernel::cleanup::remove_dir_all(&staging);
                io_failure(&approved, error)
            })?;
        }
        std::fs::rename(&staging, &approved).map_err(|error| {
            rekall_kernel::cleanup::remove_dir_all(&staging);
            io_failure(&approved, error)
        })?;
        Ok(approved)
    }
}

fn task_directory(data_root: &Path, project_id: Id, task_id: Id) -> Result<PathBuf> {
    let data_root =
        std::path::absolute(data_root).map_err(|error| io_failure(data_root, error))?;
    let task_dir = data_root
        .join("previews")
        .join(project_id.to_string())
        .join("tasks")
        .join(task_id.to_string());
    std::fs::create_dir_all(&task_dir).map_err(|error| io_failure(&task_dir, error))?;
    Ok(task_dir)
}

fn write_snapshot_files(staging: &Path, task_dir: &Path, snapshot: &MockupSnapshot) -> Result<()> {
    let entry = staging.join(ENTRY);
    std::fs::write(&entry, snapshot.html().as_bytes()).map_err(|error| io_failure(&entry, error))?;
    for (relative, asset) in snapshot.assets() {
        let destination = staging.join(relative);
        if let Some(parent) = destination.parent() {
            std::fs::create_dir_all(parent).map_err(|error| io_failure(parent, error))?;
        }
        std::fs::write(&destination, asset.bytes().as_ref())
            .map_err(|error| io_failure(&destination, error))?;
    }
    let comments_source = task_dir.join(COMMENTS_FILE);
    if comments_source.is_file() {
        let comments_dest = staging.join(COMMENTS_FILE);
        std::fs::copy(&comments_source, &comments_dest)
            .map_err(|error| io_failure(&comments_dest, error))?;
    }
    Ok(())
}

#[derive(Clone, Copy)]
enum DirectoryMode {
    Create,
    Read,
}

fn open_directories(root: &Dir, relative: &Path, mode: DirectoryMode) -> Result<Dir> {
    let mut directory = root
        .try_clone()
        .map_err(|error| io_failure(relative, error))?;
    let mut path = PathBuf::new();
    for component in relative {
        path.push(component);
        if matches!(mode, DirectoryMode::Create) {
            match directory.create_dir(component) {
                Ok(()) => {}
                Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
                Err(error) => return Err(io_failure(&path, error)),
            }
        }
        directory = open_child_directory(&directory, Path::new(component), &path)?;
    }
    Ok(directory)
}

fn open_child_directory(parent: &Dir, name: &Path, path: &Path) -> Result<Dir> {
    parent.open_dir_nofollow(name).map_err(|error| {
        let wrong_type = parent
            .symlink_metadata(name)
            .is_ok_and(|metadata| !metadata.is_dir());
        if wrong_type {
            return invalid_file(path, "expected a real directory");
        }
        read_failure(path, error)
    })
}

#[derive(Clone, Debug)]
pub struct MockupSnapshot {
    pub(super) html: String,
    assets: HashMap<String, MockupAsset>,
}

impl MockupSnapshot {
    pub fn html(&self) -> &str {
        &self.html
    }

    pub fn asset(&self, relative_path: &str) -> Option<&MockupAsset> {
        self.assets.get(relative_path)
    }

    pub fn assets(&self) -> impl Iterator<Item = (&str, &MockupAsset)> {
        self.assets.iter().map(|(path, asset)| (path.as_str(), asset))
    }
}

#[derive(Clone, Debug)]
pub struct MockupAsset {
    mime: &'static str,
    bytes: Bytes,
}

impl MockupAsset {
    pub fn mime(&self) -> &'static str {
        self.mime
    }

    pub fn bytes(&self) -> Bytes {
        self.bytes.clone()
    }
}

#[derive(Default)]
struct BundleReader {
    html: Option<String>,
    assets: HashMap<String, MockupAsset>,
    bytes: usize,
}

impl BundleReader {
    fn load(draft: Dir) -> Result<MockupSnapshot> {
        let mut reader = Self::default();
        let mut directories = vec![Folder::open(draft, String::new())?];
        while let Some(folder) = directories.last_mut() {
            let Some(entry) = folder.entries.next() else {
                directories.pop();
                continue;
            };
            let entry = entry.map_err(|error| read_failure(Path::new(&folder.relative), error))?;
            let name = entry.file_name();
            let name = name
                .to_str()
                .filter(|name| !name.contains(['\\', ':']))
                .ok_or_else(|| invalid_file(Path::new(&folder.relative), "invalid filename"))?;
            let relative = format!("{}{name}", folder.relative);
            let path = Path::new(&relative);
            let kind = entry
                .file_type()
                .map_err(|error| read_failure(path, error))?;
            if kind.is_dir() {
                let child = open_child_directory(&folder.directory, Path::new(name), path)?;
                directories.push(Folder::open(child, format!("{relative}/"))?);
            } else {
                reader.read_entry(&folder.directory, Path::new(name), relative, kind)?;
            }
        }
        let html = reader
            .html
            .ok_or_else(|| invalid_file(Path::new(ENTRY), "entry document is missing"))?;
        Ok(MockupSnapshot {
            html,
            assets: reader.assets,
        })
    }

    fn read_entry(
        &mut self,
        directory: &Dir,
        name: &Path,
        relative: String,
        kind: FileType,
    ) -> Result<()> {
        let path = Path::new(&relative);
        if !kind.is_file() {
            return Err(invalid_file(path, "only regular files are supported"));
        }
        if self.assets.len() + usize::from(self.html.is_some()) >= MAX_FILES {
            return Err(RekallError::illegal("Mockup exceeds the 256-file limit."));
        }

        if relative == ENTRY {
            let bytes = self.read_file(directory, name, path)?;
            let html =
                String::from_utf8(bytes).map_err(|_| invalid_file(path, "HTML must be UTF-8"))?;
            if html
                .trim_matches(|character: char| {
                    character.is_whitespace() || character == '\u{feff}'
                })
                .is_empty()
            {
                return Err(invalid_file(path, "HTML is empty"));
            }
            self.html = Some(html);
        } else {
            let mime =
                asset_mime(path).ok_or_else(|| invalid_file(path, "unsupported asset type"))?;
            let bytes = self.read_file(directory, name, path)?;
            self.assets.insert(
                relative,
                MockupAsset {
                    mime,
                    bytes: bytes.into(),
                },
            );
        }
        Ok(())
    }

    fn read_file(&mut self, directory: &Dir, name: &Path, path: &Path) -> Result<Vec<u8>> {
        let mut options = OpenOptions::new();
        options.read(true).follow(FollowSymlinks::No).nonblock(true);
        let file = directory.open_with(name, &options).map_err(|error| {
            let wrong_type = directory
                .symlink_metadata(name)
                .is_ok_and(|metadata| !metadata.is_file());
            if wrong_type {
                return invalid_file(path, "only regular files are supported");
            }
            read_failure(path, error)
        })?;
        let metadata = file.metadata().map_err(|error| read_failure(path, error))?;
        if !metadata.is_file() || metadata.nlink() != 1 {
            return Err(invalid_file(path, "expected a regular file with one link"));
        }
        let remaining = MAX_BYTES - self.bytes;
        if metadata.len() > remaining as u64 {
            return Err(bundle_too_large());
        }
        let mut bytes = Vec::new();
        file.take(remaining as u64 + 1)
            .read_to_end(&mut bytes)
            .map_err(|error| read_failure(path, error))?;
        if bytes.len() > remaining {
            return Err(bundle_too_large());
        }
        if bytes.is_empty() {
            return Err(invalid_file(path, "file is empty"));
        }
        self.bytes += bytes.len();
        Ok(bytes)
    }
}

struct Folder {
    directory: Dir,
    relative: String,
    entries: ReadDir,
}

impl Folder {
    fn open(directory: Dir, relative: String) -> Result<Self> {
        let entries = directory
            .entries()
            .map_err(|error| read_failure(Path::new(&relative), error))?;
        Ok(Self {
            directory,
            relative,
            entries,
        })
    }
}

fn asset_mime(path: &Path) -> Option<&'static str> {
    match path.extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "css" => Some("text/css; charset=utf-8"),
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        "avif" => Some("image/avif"),
        "ico" => Some("image/x-icon"),
        "bmp" => Some("image/bmp"),
        "woff" => Some("font/woff"),
        "woff2" => Some("font/woff2"),
        "ttf" => Some("font/ttf"),
        "otf" => Some("font/otf"),
        _ => None,
    }
}

fn invalid_file(path: &Path, reason: &str) -> RekallError {
    RekallError::illegal(format!("Mockup file '{}': {reason}.", path.display()))
}

fn bundle_too_large() -> RekallError {
    RekallError::illegal("Mockup exceeds the 32 MiB limit.")
}

fn read_failure(path: &Path, error: io::Error) -> RekallError {
    if error.kind() == io::ErrorKind::NotFound {
        return invalid_file(path, "file or directory is missing");
    }
    io_failure(path, error)
}

fn io_failure(path: &Path, error: io::Error) -> RekallError {
    tracing::error!(path = %path.display(), %error, "mockup file access failed");
    RekallError::internal(InternalFailure::Io, "Could not access the mockup files.")
}

#[cfg(test)]
#[path = "../../tests/unit/preview/mockup_files_tests.rs"]
mod tests;
