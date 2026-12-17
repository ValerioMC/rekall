use std::fs;

use tempfile::TempDir;

use super::*;

struct Workspace {
    data: TempDir,
    project: Id,
    task: Id,
    paths: MockupPaths,
}

impl Workspace {
    fn new() -> Self {
        let data = tempfile::tempdir().unwrap();
        let project = Id::random();
        let task = Id::random();
        let paths = MockupPaths::prepare(data.path(), project, task).unwrap();
        Self {
            data,
            project,
            task,
            paths,
        }
    }

    fn write_entry(&self, html: &[u8]) {
        fs::write(self.paths.draft().join("index.html"), html).unwrap();
    }
}

#[test]
fn preparation_is_idempotent_and_shared_assets_are_copied() {
    let workspace = Workspace::new();
    workspace.write_entry(b"<p>First task</p>");
    let other =
        MockupPaths::prepare(workspace.data.path(), workspace.project, Id::random()).unwrap();
    assert_eq!(other.shared(), workspace.paths.shared());
    assert_ne!(other.draft(), workspace.paths.draft());

    let shared_css = other.shared().join("base.css");
    fs::write(&shared_css, b"body { color: black }").unwrap();
    for paths in [&workspace.paths, &other] {
        fs::copy(&shared_css, paths.draft().join("base.css")).unwrap();
    }
    fs::write(other.draft().join("index.html"), b"<p>Second task</p>").unwrap();
    fs::write(&shared_css, b"body { color: red }").unwrap();
    fs::write(other.draft().join("second.css"), b"p {}").unwrap();

    let prepared =
        MockupPaths::prepare(workspace.data.path(), workspace.project, workspace.task).unwrap();
    assert_eq!(prepared.draft(), workspace.paths.draft());
    assert_eq!(prepared.shared(), workspace.paths.shared());
    let first = prepared.load().unwrap();
    let second = other.load().unwrap();
    assert_eq!(first.html(), "<p>First task</p>");
    assert_eq!(second.html(), "<p>Second task</p>");
    assert_eq!(
        first.asset("base.css").unwrap().bytes().as_ref(),
        b"body { color: black }"
    );
    assert_eq!(
        second.asset("base.css").unwrap().bytes().as_ref(),
        b"body { color: black }"
    );
    assert!(first.asset("second.css").is_none());
}

#[test]
fn snapshot_owns_its_html_and_nested_asset_bytes() {
    let workspace = Workspace::new();
    workspace.write_entry(b"<p>First version</p>");
    let assets = workspace.paths.draft().join("assets");
    fs::create_dir(&assets).unwrap();
    fs::write(assets.join("style.css"), b"body {}").unwrap();
    let snapshot = workspace.paths.load().unwrap();

    workspace.write_entry(b"<p>Later version</p>");
    fs::remove_dir_all(assets).unwrap();
    assert_eq!(snapshot.html(), "<p>First version</p>");
    let css = snapshot.asset("assets/style.css").unwrap();
    assert_eq!(css.bytes().as_ref(), b"body {}");
    assert_eq!(css.mime(), "text/css; charset=utf-8");
}

#[test]
fn rejects_missing_empty_or_invalid_html() {
    let workspace = Workspace::new();
    assert!(workspace.paths.load().unwrap_err().is_illegal_argument());
    for bytes in [&b" "[..], &b""[..], &[0xff][..]] {
        workspace.write_entry(bytes);
        assert!(workspace.paths.load().unwrap_err().is_illegal_argument());
    }
}

#[test]
fn rejects_unsupported_file_types() {
    let workspace = Workspace::new();
    workspace.write_entry(b"<p>Mockup</p>");
    for name in ["script.js", "icon.svg", "page.html"] {
        let path = workspace.paths.draft().join(name);
        fs::write(&path, b"unsupported").unwrap();
        assert!(workspace.paths.load().unwrap_err().is_illegal_argument());
        fs::remove_file(path).unwrap();
    }
}

#[test]
fn enforces_bundle_limits() {
    let workspace = Workspace::new();
    workspace.write_entry(b"<p>Mockup</p>");
    let oversized = workspace.paths.draft().join("large.png");
    fs::File::create(&oversized)
        .unwrap()
        .set_len(MAX_BYTES as u64)
        .unwrap();
    assert!(workspace
        .paths
        .load()
        .unwrap_err()
        .message()
        .contains("32 MiB"));
    fs::remove_file(oversized).unwrap();

    for index in 1..MAX_FILES {
        fs::write(
            workspace.paths.draft().join(format!("{index}.css")),
            b"p {}",
        )
        .unwrap();
    }
    assert!(workspace.paths.load().is_ok());
    fs::write(workspace.paths.draft().join("excess.css"), b"p {}").unwrap();
    assert!(workspace
        .paths
        .load()
        .unwrap_err()
        .message()
        .contains("256"));
}

#[test]
#[cfg(unix)]
fn rejects_file_directory_and_intermediate_symlinks() {
    use std::os::unix::fs::symlink;

    let workspace = Workspace::new();
    workspace.write_entry(b"<p>Mockup</p>");
    let outside = tempfile::tempdir().unwrap();
    let css = outside.path().join("outside.css");
    fs::write(&css, b"body {}").unwrap();
    for (name, target) in [("link.css", css.as_path()), ("nested", outside.path())] {
        let link = workspace.paths.draft().join(name);
        symlink(target, &link).unwrap();
        assert!(workspace.paths.load().unwrap_err().is_illegal_argument());
        fs::remove_file(link).unwrap();
    }

    let project_directory = workspace.paths.shared().parent().unwrap();
    let displaced = workspace.data.path().join("displaced");
    fs::rename(project_directory, &displaced).unwrap();
    symlink(&displaced, project_directory).unwrap();
    assert!(workspace.paths.load().unwrap_err().is_illegal_argument());
    assert!(
        MockupPaths::prepare(workspace.data.path(), workspace.project, workspace.task).is_err()
    );
}

#[test]
#[cfg(unix)]
fn rejects_special_files_and_external_hard_links() {
    use std::os::unix::net::UnixListener;

    let workspace = Workspace::new();
    workspace.write_entry(b"<p>Mockup</p>");
    let socket = workspace.paths.draft().join("socket");
    let socket_home = tempfile::tempdir().unwrap();
    let short_path = socket_home.path().join("socket");
    let listener = UnixListener::bind(&short_path).unwrap();
    fs::rename(short_path, &socket).unwrap();
    assert!(workspace.paths.load().unwrap_err().is_illegal_argument());
    drop(listener);
    fs::remove_file(socket).unwrap();

    let outside = workspace.paths.shared().join("base.css");
    fs::write(&outside, b"body {}").unwrap();
    fs::hard_link(&outside, workspace.paths.draft().join("base.css")).unwrap();
    assert!(workspace.paths.load().unwrap_err().is_illegal_argument());
}
