use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};

use async_trait::async_trait;

use rekall_kernel::{cleanup, Id, InternalFailure, RekallError, Result};
use rekall_store::ConnectionKind;
use rekall_core::claude::{SessionProvider, TerminalConnection, TerminalLaunch};
use rekall_core::connection::{ConnectionAccessService, CredentialDesk, GrafanaCredential, AtlassianCredential, KubeAccess, Secret, SecretStore};
use tracing::{info, warn};

use super::credential_session::CredentialSession;
use super::guard_rails::{deny_rules, picture_read_rules, settings_document};
use super::helper_scripts::{api_wrapper, git_helper, kube_plugin, CredentialRequest, CONFLUENCE_API, GITHUB_API, GITLAB_API, GIT_HELPER, GRAFANA_API, JIRA_API, KUBE_PLUGIN};
use super::session_kubeconfig::{exec_credential, session_kubeconfig, SessionCluster};
use super::{CredentialPurpose, HandOut, Refusal, SessionEnvironment};

/// What every URL a helper asks starts with, after the host; a session never needs to name it.
pub const CREDENTIAL_ENDPOINT_PREFIX: &str = "/api/terminal/";
const KUBECONFIG_FILE: &str = "kubeconfig";
const SETTINGS_FILE: &str = "claude-settings.json";
const CREDENTIAL_HEADER_FILE: &str = "credential-header";

/// Opens a credential session for every terminal whose project binds a connection with a stored
/// credential, answers its helpers, and closes it with the terminal. Every Claude terminal also gets
/// settings to read the pictures. The only reader of credentials outside the console's own services.
pub struct CredentialBroker {
    secrets: Arc<dyn SecretStore>,
    access: ConnectionAccessService,
    /// Where the helpers ask, `http://127.0.0.1:<port>`.
    endpoint: String,
    root: PathBuf,
    pictures: Option<PathBuf>,
    sessions: Mutex<HashMap<Id, Arc<CredentialSession>>>,
}

impl CredentialBroker {
    /// `root` holds one folder per live session; anything left in it by a Rekall that did not stop cleanly is removed.
    pub fn new(secrets: Arc<dyn SecretStore>, access: ConnectionAccessService, endpoint: String, root: PathBuf) -> Self {
        cleanup::remove_dir_all(&root);
        Self { secrets, access, endpoint, root, pictures: None, sessions: Mutex::new(HashMap::new()) }
    }

    /// Claude sessions then read the files of the pictures folder without asking.
    pub fn with_readable_pictures(mut self, folder: Option<PathBuf>) -> Self {
        self.pictures = folder;
        self
    }

    /// What to add to the terminal's environment, or nothing when it needs neither credentials nor
    /// settings. The helpers are shell scripts, so a Windows terminal gets none.
    pub async fn open(&self, terminal_id: Id, launch: &TerminalLaunch, provider: SessionProvider) -> Result<Option<SessionEnvironment>> {
        if !cfg!(unix) {
            return Ok(None);
        }
        let usable: Vec<TerminalConnection> = launch.connections.iter().filter(|connection| connection.credential_set).cloned().collect();
        if usable.is_empty() {
            return self.open_for_pictures(terminal_id, provider);
        }
        let folder = self.root.join(terminal_id.to_string());
        create_private_folder(&folder)?;
        // Claude Code matches its deny rules against the real path, so a symlinked root is resolved.
        let folder = folder.canonicalize().unwrap_or(folder);
        let session = CredentialSession {
            task_id: launch.task_id,
            token: Secret::new(new_token()),
            folder,
            connections: usable,
        };
        let environment = match self.write_helpers(terminal_id, &session, provider).await {
            Ok(environment) => environment,
            Err(failure) => {
                cleanup::remove_dir_all(&session.folder);
                return Err(failure);
            }
        };
        self.sessions().insert(terminal_id, Arc::new(session));
        info!(%terminal_id, "Opened a credential session");
        Ok(Some(environment))
    }

    /// Ends the session: its token stops working and its folder is removed. Idempotent.
    pub fn close(&self, terminal_id: Id) {
        if self.sessions().remove(&terminal_id).is_some() {
            info!(%terminal_id, "Closed a credential session");
        }
        cleanup::remove_dir_all(&self.root.join(terminal_id.to_string()));
    }

    /// A Claude session with no credential still needs the settings to read the pictures. Codex's
    /// sandbox reads them as it is.
    fn open_for_pictures(&self, terminal_id: Id, provider: SessionProvider) -> Result<Option<SessionEnvironment>> {
        if provider != SessionProvider::Claude || self.pictures.is_none() {
            return Ok(None);
        }
        let folder = self.root.join(terminal_id.to_string());
        create_private_folder(&folder)?;
        let settings = folder.join(SETTINGS_FILE);
        write_private(&settings, &settings_document(picture_read_rules(self.pictures.as_deref()), Vec::new()))?;
        Ok(Some(SessionEnvironment { claude_settings: Some(settings), ..SessionEnvironment::default() }))
    }

    pub fn has_session(&self, terminal_id: Id) -> bool {
        self.sessions().contains_key(&terminal_id)
    }

    /// The credential of `label` in the shape `purpose` reads, for a live terminal presenting its own
    /// token. Every request about a connection the terminal binds is logged, granted or refused;
    /// a credential is handed out only once its line is written.
    pub async fn hand_out(&self, terminal_id: Id, presented: Option<&str>, label: &str, purpose: CredentialPurpose) -> HandOut {
        let Some(session) = self.sessions().get(&terminal_id).cloned() else {
            warn!(%terminal_id, label, "A credential was asked for by a terminal with no credential session");
            return HandOut::refused(Refusal::Missing, "This terminal has no credentials: it has ended, or its project binds no connection with one.");
        };
        let Some(connection) = session.connection(label).cloned() else {
            warn!(%terminal_id, label, "A credential was asked for a connection the terminal's project does not bind");
            return HandOut::refused(Refusal::Missing, format!("This terminal's project uses no connection labelled '{label}'."));
        };
        if !session.accepts(presented) {
            return self.refuse(&session, &connection, terminal_id, Refusal::Forbidden, "the token is not this terminal's").await;
        }
        if !purpose.serves(connection.kind) {
            return self.refuse(&session, &connection, terminal_id, Refusal::WrongPurpose, "the helper asked for a shape this kind of connection does not have").await;
        }
        let body = match self.answer(&connection, purpose).await {
            Ok(body) => body,
            Err((refusal, why)) => return self.refuse(&session, &connection, terminal_id, refusal, &why).await,
        };
        if let Err(failure) = self.access.record_granted(connection.connection_id, session.task_id, terminal_id).await {
            warn!(%failure, %terminal_id, label, "A credential was not handed out because its access could not be logged");
            return HandOut::refused(Refusal::Failed, "Rekall could not log this access, so it handed nothing out.");
        }
        let content_type = if purpose == CredentialPurpose::Kubectl { "application/json" } else { "text/plain; charset=utf-8" };
        HandOut::Granted { body, content_type }
    }

    async fn refuse(&self, session: &CredentialSession, connection: &TerminalConnection, terminal_id: Id, refusal: Refusal, why: &str) -> HandOut {
        if let Err(failure) = self.access.record_refused(connection.connection_id, session.task_id, terminal_id, why).await {
            warn!(%failure, %terminal_id, label = connection.label, "A refused credential request could not be logged");
        }
        HandOut::refused(refusal, format!("Rekall refused the credential of '{}': {why}.", connection.label))
    }

    /// The stored credential written the way `purpose` reads it.
    async fn answer(&self, connection: &TerminalConnection, purpose: CredentialPurpose) -> std::result::Result<Secret, (Refusal, String)> {
        let stored = match self.read(&connection.secret_ref).await {
            Ok(stored) => stored,
            Err(RekallError::NotFound(_)) => return Err((Refusal::Missing, "no credential is stored for it; set one on the Connections page".into())),
            Err(failure) => return Err((Refusal::Failed, format!("the OS credential store failed ({})", failure.message()))),
        };
        match purpose {
            CredentialPurpose::Kubectl => {
                let access = KubeAccess::from_stored(&stored).map_err(|failure| (Refusal::Failed, failure.message().to_string()))?;
                exec_credential(&access).map(Secret::new).map_err(|why| (Refusal::Failed, why))
            }
            CredentialPurpose::Git => Ok(Secret::new(format!("username=oauth2\npassword={}\n", stored.expose()))),
            CredentialPurpose::Gitlab => Ok(Secret::new(format!("PRIVATE-TOKEN: {}\n", stored.expose()))),
            CredentialPurpose::Github => Ok(Secret::new(format!("Authorization: Bearer {}\n", stored.expose()))),
            CredentialPurpose::Grafana => {
                let credential = GrafanaCredential::from_stored(&stored).map_err(|failure| (Refusal::Failed, failure.message().to_string()))?;
                Ok(Secret::new(format!("Authorization: {}\n", credential.authorization().expose())))
            }
            CredentialPurpose::Jira | CredentialPurpose::Confluence => {
                let credential = AtlassianCredential::from_stored(&stored).map_err(|failure| (Refusal::Failed, failure.message().to_string()))?;
                Ok(Secret::new(format!("Authorization: {}\n", credential.authorization().expose())))
            }
        }
    }

    async fn write_helpers(&self, terminal_id: Id, session: &CredentialSession, provider: SessionProvider) -> Result<SessionEnvironment> {
        let folder = &session.folder;
        let connections = &session.connections;
        let endpoint = format!("{}{CREDENTIAL_ENDPOINT_PREFIX}{terminal_id}/credentials", self.endpoint);
        let mut environment = SessionEnvironment { path_prefix: Some(folder.clone()), ..SessionEnvironment::default() };
        let readable = picture_read_rules(self.pictures.as_deref());
        let header_file = prepare_helper_authentication(session, provider, &endpoint, readable, &mut environment)?;
        let request = CredentialRequest { endpoint: &endpoint, header_file: header_file.as_deref() };
        let clusters = self.clusters_of(connections).await;
        if !clusters.is_empty() {
            let plugin = folder.join(KUBE_PLUGIN);
            write_script(&plugin, &kube_plugin(&request))?;
            let sessions: Vec<SessionCluster<'_>> =
                clusters.iter().map(|(connection, access)| SessionCluster { label: &connection.label, access, namespace: connection.target.as_deref() }).collect();
            let kubeconfig = folder.join(KUBECONFIG_FILE);
            write_private(&kubeconfig, &session_kubeconfig(&sessions, &plugin))?;
            environment.kubeconfig = Some(kubeconfig);
        }
        let git_hosts: Vec<&TerminalConnection> =
            connections.iter().filter(|connection| matches!(connection.kind, ConnectionKind::Gitlab | ConnectionKind::Github)).collect();
        if !git_hosts.is_empty() {
            let helper = folder.join(GIT_HELPER);
            write_script(&helper, &git_helper(&request))?;
            environment.git_config = git_config(&git_hosts, &helper);
        }
        let gitlabs: Vec<&TerminalConnection> = connections.iter().filter(|connection| connection.kind == ConnectionKind::Gitlab).collect();
        if !gitlabs.is_empty() {
            write_script(&folder.join(GITLAB_API.name), &api_wrapper(&GITLAB_API, &request, &gitlabs))?;
        }
        let githubs: Vec<&TerminalConnection> = connections.iter().filter(|connection| connection.kind == ConnectionKind::Github).collect();
        if !githubs.is_empty() {
            write_script(&folder.join(GITHUB_API.name), &api_wrapper(&GITHUB_API, &request, &githubs))?;
        }
        let jiras: Vec<&TerminalConnection> = connections.iter().filter(|connection| connection.kind == ConnectionKind::Jira).collect();
        if !jiras.is_empty() {
            write_script(&folder.join(JIRA_API.name), &api_wrapper(&JIRA_API, &request, &jiras))?;
        }
        let confluences: Vec<&TerminalConnection> = connections.iter().filter(|connection| connection.kind == ConnectionKind::Confluence).collect();
        if !confluences.is_empty() {
            write_script(&folder.join(CONFLUENCE_API.name), &api_wrapper(&CONFLUENCE_API, &request, &confluences))?;
        }
        let grafanas: Vec<&TerminalConnection> = connections.iter().filter(|connection| connection.kind == ConnectionKind::Grafana).collect();
        if !grafanas.is_empty() {
            write_script(&folder.join(GRAFANA_API.name), &api_wrapper(&GRAFANA_API, &request, &grafanas))?;
        }
        Ok(environment)
    }

    /// Each cluster with what its stored kubeconfig says of it. One that no longer reads is left
    /// out and logged: its `kubectl --context` then fails plainly instead of the whole terminal.
    async fn clusters_of<'a>(&self, connections: &'a [TerminalConnection]) -> Vec<(&'a TerminalConnection, KubeAccess)> {
        let mut clusters = Vec::new();
        for connection in connections.iter().filter(|connection| connection.kind == ConnectionKind::Kubernetes) {
            match self.read(&connection.secret_ref).await.and_then(|stored| KubeAccess::from_stored(&stored)) {
                Ok(access) => clusters.push((connection, access)),
                Err(failure) => warn!(%failure, label = connection.label, "A cluster's stored kubeconfig could not be read, so the terminal cannot reach it"),
            }
        }
        clusters
    }

    /// The keychain may block on a prompt, so it is read off the async runtime.
    async fn read(&self, account: &str) -> Result<Secret> {
        let secrets = self.secrets.clone();
        let account = account.to_string();
        tokio::task::spawn_blocking(move || secrets.read(&account)).await.map_err(|failure| RekallError::internal(InternalFailure::Background, failure))?
    }

    fn sessions(&self) -> MutexGuard<'_, HashMap<Id, Arc<CredentialSession>>> {
        self.sessions.lock().expect("never poisoned")
    }
}

#[async_trait]
impl CredentialDesk for CredentialBroker {
    async fn hand_out(&self, terminal_id: Id, presented: Option<&str>, label: &str, purpose: CredentialPurpose) -> HandOut {
        CredentialBroker::hand_out(self, terminal_id, presented, label, purpose).await
    }
}

fn prepare_helper_authentication(
    session: &CredentialSession,
    provider: SessionProvider,
    endpoint: &str,
    readable: Vec<String>,
    environment: &mut SessionEnvironment,
) -> Result<Option<PathBuf>> {
    match provider {
        SessionProvider::Claude => {
            let settings = session.folder.join(SETTINGS_FILE);
            write_private(&settings, &settings_document(readable, deny_rules(&session.folder, endpoint)))?;
            environment.claude_settings = Some(settings);
            environment.token = Some(session.token.expose().to_owned());
            Ok(None)
        }
        SessionProvider::Codex | SessionProvider::Antigravity => {
            let file = session.folder.join(CREDENTIAL_HEADER_FILE);
            let header = Secret::new(format!("X-Rekall-Credential-Token: {}\n", session.token.expose()));
            write_private(&file, header.expose())?;
            Ok(Some(file))
        }
    }
}

/// For each GitLab or GitHub host: an empty helper that drops any configured elsewhere, then Rekall's.
/// Several bindings of one server share its token, so the first one answers for the host.
fn git_config(git_hosts: &[&TerminalConnection], helper: &Path) -> Vec<(String, String)> {
    let mut entries = Vec::new();
    for connection in git_hosts {
        let Some(instance) = connection.instance_url.as_deref() else { continue };
        let key = format!("credential.{}.helper", instance.trim_end_matches('/'));
        if entries.iter().any(|(known, _)| *known == key) {
            continue;
        }
        entries.push((key.clone(), String::new()));
        entries.push((key, format!("!'{}' {}", helper.display(), connection.label)));
    }
    entries
}

/// 244 random bits: two version-4 UUIDs without their dashes.
fn new_token() -> String {
    format!("{}{}", Id::random(), Id::random()).replace('-', "")
}

fn create_private_folder(folder: &Path) -> Result<()> {
    std::fs::create_dir_all(folder).map_err(|failure| RekallError::internal(InternalFailure::Io, format!("could not create {}: {failure}", folder.display())))?;
    set_mode(folder, 0o700)
}

fn write_script(path: &Path, text: &str) -> Result<()> {
    write_private(path, text)?;
    set_mode(path, 0o700)
}

fn write_private(path: &Path, text: &str) -> Result<()> {
    std::fs::write(path, text).map_err(|failure| RekallError::internal(InternalFailure::Io, format!("could not write {}: {failure}", path.display())))?;
    set_mode(path, 0o600)
}

#[cfg(unix)]
fn set_mode(path: &Path, mode: u32) -> Result<()> {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(mode))
        .map_err(|failure| RekallError::internal(InternalFailure::Io, format!("could not restrict {}: {failure}", path.display())))
}

#[cfg(not(unix))]
fn set_mode(_path: &Path, _mode: u32) -> Result<()> {
    Ok(())
}

#[cfg(test)]
#[path = "../../tests/unit/connection/credential_broker_tests.rs"]
mod tests;
