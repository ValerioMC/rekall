use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use rekall_core::{
    antigravity::AntigravitySetup, codex::CodexSetup, connection::InMemorySecretStore,
};
use rekall_infra::config::Properties;

use super::*;

fn write_executable(path: &Path, script: &str) {
    fs::write(path, script).unwrap();
    fs::set_permissions(path, fs::Permissions::from_mode(0o755)).unwrap();
}

fn prepare_connected_providers(home: &Path, endpoint: &str) -> PathBuf {
    let bin = home.join("bin");
    let codex_skill = home.join(".codex/skills/rekall");
    let antigravity_config = home.join(".gemini/config");
    fs::create_dir_all(&bin).unwrap();
    fs::create_dir_all(&codex_skill).unwrap();
    fs::create_dir_all(&antigravity_config).unwrap();
    fs::write(codex_skill.join("SKILL.md"), "outdated skill").unwrap();
    fs::write(
        antigravity_config.join("mcp_config.json"),
        format!(r#"{{"mcpServers":{{"rekall":{{"url":"{endpoint}"}}}}}}"#),
    )
    .unwrap();
    write_executable(
        &bin.join("codex"),
        &format!(
            r#"#!/bin/sh
if [ "$*" != 'mcp list --json' ]; then
    touch codex-registration-write
    exit 1
fi
printf '%s' '[{{"name":"rekall","enabled":true,"transport":{{"url":"{endpoint}"}}}}]'
"#,
        ),
    );
    write_executable(
        &bin.join("agy"),
        "#!/bin/sh\ntouch antigravity-registration-write\nexit 1\n",
    );
    let login_shell = bin.join("login-shell");
    write_executable(
        &login_shell,
        "#!/bin/sh\nexec /usr/bin/env -i PATH=/usr/bin:/bin /bin/sh -c \"$4\"\n",
    );
    login_shell
}

#[tokio::test]
async fn startup_refreshes_the_skills_of_connected_providers() {
    let home = tempfile::tempdir().unwrap();
    let port = 47355;
    let login_shell =
        prepare_connected_providers(home.path(), &format!("http://localhost:{port}/mcp"));
    let config = AppConfig::from_sources(&Properties::of(&[
        ("user.home", home.path().to_str().unwrap()),
        ("rekall.terminal.shell", login_shell.to_str().unwrap()),
        ("rekall.backup.enabled", "false"),
    ]));
    let options = StartOptions {
        secrets: Some(Arc::new(InMemorySecretStore::new())),
        ..StartOptions::default()
    };
    let database = rekall_store::open_in_memory().await.unwrap();
    let instance = Instance::build(
        &config,
        database,
        SetupStatus::Ready,
        Restarter::disabled(),
        port,
        &options,
    );
    instance.ready();

    let result = tokio::time::timeout(Duration::from_secs(3), async {
        loop {
            let codex = instance.api.codex.setup().await.unwrap();
            let antigravity = instance.api.antigravity.setup().await.unwrap();
            if codex == CodexSetup::Connected && antigravity == AntigravitySetup::Connected {
                break;
            }
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    })
    .await;
    instance.close_hooks().await;
    instance.database.close().await.unwrap();
    result.expect("startup should refresh both bundled skills");
    assert!(!home.path().join("codex-registration-write").exists());
    assert!(!home.path().join("antigravity-registration-write").exists());
}
