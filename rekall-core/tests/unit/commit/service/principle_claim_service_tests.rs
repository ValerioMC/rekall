use std::path::Path;

use super::*;

async fn read(folder: &Path, name: &str) -> Option<String> {
    text_of(&folder.join(name)).await
}

#[tokio::test]
async fn only_a_small_regular_text_file_is_read() {
    let folder = tempfile::tempdir().unwrap();
    std::fs::write(folder.path().join("app.ts"), "import x").unwrap();
    std::fs::write(folder.path().join("large.ts"), vec![b'a'; TEXT_BYTES_MAX as usize + 1]).unwrap();
    std::fs::write(folder.path().join("binary.ts"), [0u8, 159, 146, 150]).unwrap();
    std::fs::write(folder.path().join("zeroed.ts"), "a\0b").unwrap();
    std::fs::create_dir(folder.path().join("inner")).unwrap();

    assert_eq!(read(folder.path(), "app.ts").await.as_deref(), Some("import x"));
    for unread in ["large.ts", "binary.ts", "zeroed.ts", "inner", "deleted.ts"] {
        assert_eq!(read(folder.path(), unread).await, None, "{unread}");
    }
}

#[cfg(unix)]
#[tokio::test]
async fn a_link_is_never_read_through() {
    let folder = tempfile::tempdir().unwrap();
    std::fs::write(folder.path().join("app.ts"), "import x").unwrap();
    std::os::unix::fs::symlink(folder.path().join("app.ts"), folder.path().join("link.ts")).unwrap();

    assert_eq!(read(folder.path(), "link.ts").await, None);
}
