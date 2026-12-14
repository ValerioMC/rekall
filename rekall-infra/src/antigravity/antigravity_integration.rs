use std::fs;
use std::path::Path;
use std::process::Output;
use std::sync::Arc;
use std::time::{Duration, Instant as MonotonicInstant};

use async_trait::async_trait;
use rekall_core::antigravity::{AntigravityClient, AntigravityModel, AntigravitySetup, AntigravityUsage, AntigravityUsageBucket, AntigravityUsageEvidence};
use rekall_kernel::{Instant, RekallError, Result};
use serde::Deserialize;
use serde_json::Value;
use tokio::sync::Mutex;
use tokio::time::timeout;
use tracing::{debug, info, warn};

use super::rekall_skill::AntigravityRekallSkill;
use super::AntigravityCli;

const SERVER_NAME: &str = "rekall";
const USAGE_TTL: Duration = Duration::from_secs(60);
const CLI_TIMEOUT: Duration = Duration::from_secs(30);
const USAGE_MODEL_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Clone)]
pub struct AntigravityIntegration {
    cli: AntigravityCli,
    endpoint: String,
    usage: Arc<Mutex<Option<(MonotonicInstant, AntigravityUsage)>>>,
    install: Arc<Mutex<()>>,
}

#[derive(Deserialize)]
struct UsageEnvelope {
    status: String,
    command: Option<UsageCommand>,
}

#[derive(Deserialize)]
struct UsageCommand {
    data: Option<UsageData>,
}

#[derive(Deserialize)]
struct UsageData {
    #[serde(default)]
    groups: Vec<UsageGroup>,
}

#[derive(Deserialize)]
struct UsageGroup {
    name: String,
    #[serde(default)]
    buckets: Vec<RawBucket>,
}

#[derive(Deserialize)]
struct RawBucket {
    id: String,
    name: String,
    window: String,
    #[serde(default)]
    remaining_fraction: Option<f64>,
    #[serde(default)]
    reset_time: Option<String>,
}

#[derive(Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
struct UsageSettings {
    model: String,
    model_provider: String,
    use_g1_credits: bool,
}

impl AntigravityIntegration {
    pub fn new(cli: AntigravityCli, endpoint: String) -> Self {
        Self {
            cli,
            endpoint,
            usage: Arc::new(Mutex::new(None)),
            install: Arc::new(Mutex::new(())),
        }
    }

    pub async fn refresh_skill_if_outdated(&self) -> Result<()> {
        if self.cli.locate().await.is_none() {
            return Ok(());
        }
        let _gate = self.install.lock().await;
        let config_home = self.cli.config_home().await;
        let skill = AntigravityRekallSkill::under(&config_home);
        if !mcp_registered(&config_home, &self.endpoint) || skill.installed() {
            return Ok(());
        }
        skill.install()?;
        info!("Refreshed the Antigravity Rekall skill");
        Ok(())
    }

    async fn read_usage(&self) -> AntigravityUsage {
        let Some(binary) = self.cli.locate().await else {
            return AntigravityUsage::CliMissing;
        };
        let output = match timeout(
            CLI_TIMEOUT,
            self.cli.command(&binary).await.args(["--print", "/usage", "--output-format", "json"]).output(),
        )
        .await
        {
            Ok(Ok(output)) if output.status.success() => output,
            Ok(Ok(output)) => {
                debug!(status = %output.status, "Antigravity usage command exited unsuccessfully");
                return AntigravityUsage::Unavailable;
            }
            Ok(Err(failure)) => {
                debug!(%failure, "Could not run Antigravity usage command");
                return AntigravityUsage::Unavailable;
            }
            Err(_) => {
                debug!("Antigravity usage command timed out");
                return AntigravityUsage::Unavailable;
            }
        };
        match parse_usage(&output.stdout) {
            Some(buckets) if !buckets.is_empty() => AntigravityUsage::Ok {
                buckets,
                fetched_at: Instant::now(),
                evidence: self.usage_evidence(&binary).await,
            },
            _ => {
                debug!("Could not parse Antigravity account usage");
                AntigravityUsage::Unavailable
            }
        }
    }

    async fn usage_evidence(&self, binary: &Path) -> Option<AntigravityUsageEvidence> {
        let settings = usage_settings(&self.cli.cli_home().await.join("settings.json"))?;
        let default_model = if settings.model.is_empty() {
            Some("gemini".into())
        } else {
            self.verified_default_model(binary, &settings.model).await
        };
        Some(AntigravityUsageEvidence { default_model, included_usage_is_hard_limit: !settings.use_g1_credits })
    }

    async fn verified_default_model(&self, binary: &Path, saved: &str) -> Option<String> {
        let output = match timeout(USAGE_MODEL_TIMEOUT, self.run(binary, &["models"])).await {
            Ok(Ok(output)) => output,
            Ok(Err(failure)) => {
                debug!(%failure, "Could not verify the Antigravity account-default model");
                return None;
            }
            Err(_) => {
                debug!("Antigravity account-default model lookup timed out");
                return None;
            }
        };
        let models = parse_models(&String::from_utf8_lossy(&output.stdout));
        if models.is_empty() {
            return None;
        }
        Some(models.into_iter().find(|model| model.model == saved || model.display_name == saved)
            .map_or_else(|| "gemini".into(), |model| model.model))
    }

    async fn setup_for(&self) -> Result<AntigravitySetup> {
        let config_home = self.cli.config_home().await;
        if mcp_registered(&config_home, &self.endpoint) && AntigravityRekallSkill::under(&config_home).installed() {
            return Ok(AntigravitySetup::Connected);
        }
        Ok(AntigravitySetup::NotConnected)
    }

    async fn run(&self, binary: &Path, args: &[&str]) -> Result<Output> {
        let output = timeout(CLI_TIMEOUT, self.cli.command(binary).await.args(args).output())
            .await
            .map_err(|_| RekallError::conflict("Antigravity CLI did not respond in time."))?
            .map_err(|failure| RekallError::conflict(format!("Could not run Antigravity CLI: {failure}")))?;
        if !output.status.success() {
            warn!(status = %output.status, "Antigravity CLI command failed");
            return Err(RekallError::conflict(
                "Antigravity could not complete the request. Check the Antigravity CLI configuration and try again.",
            ));
        }
        Ok(output)
    }
}

#[async_trait]
impl AntigravityClient for AntigravityIntegration {
    async fn models(&self) -> Result<Vec<AntigravityModel>> {
        let binary = self.cli.require().await?;
        let output = self.run(&binary, &["models"]).await?;
        Ok(parse_models(&String::from_utf8_lossy(&output.stdout)))
    }

    async fn usage(&self, refresh: bool) -> AntigravityUsage {
        let mut cache = self.usage.lock().await;
        if let Some((_, usage)) = cache.as_ref().filter(|(read_at, _)| !refresh && read_at.elapsed() < USAGE_TTL) {
            return usage.clone();
        }
        let usage = self.read_usage().await;
        *cache = Some((MonotonicInstant::now(), usage.clone()));
        usage
    }

    async fn setup(&self) -> Result<AntigravitySetup> {
        if self.cli.locate().await.is_none() {
            return Ok(AntigravitySetup::CliMissing);
        }
        let _gate = self.install.lock().await;
        self.setup_for().await
    }

    async fn install(&self) -> Result<AntigravitySetup> {
        let binary = self.cli.require().await?;
        let _gate = self.install.lock().await;
        let config_home = self.cli.config_home().await;
        AntigravityRekallSkill::under(&config_home).install()?;
        self.run(&binary, &["mcp", "add", "--type", "http", SERVER_NAME, &self.endpoint]).await?;
        self.setup_for().await
    }
}

pub(crate) fn parse_models(stdout: &str) -> Vec<AntigravityModel> {
    stdout
        .lines()
        .filter_map(|raw| {
            let line = raw.rsplit('\r').next().unwrap_or(raw).trim();
            if line.is_empty() || line.contains("Fetching available models") {
                return None;
            }
            let (id, rest) = line.split_once(char::is_whitespace)?;
            let id = id.trim();
            let display_name = rest.trim();
            if id.is_empty() || display_name.is_empty() || !id.as_bytes()[0].is_ascii_alphanumeric() {
                return None;
            }
            Some(AntigravityModel {
                model: id.to_owned(),
                display_name: display_name.to_owned(),
            })
        })
        .collect()
}

pub(crate) fn parse_usage(stdout: &[u8]) -> Option<Vec<AntigravityUsageBucket>> {
    let envelope: UsageEnvelope = serde_json::from_slice(stdout).ok()?;
    if envelope.status != "SUCCESS" {
        return None;
    }
    let data = envelope.command?.data?;
    let mut buckets = Vec::new();
    for group in data.groups {
        for raw in group.buckets {
            let remaining = raw.remaining_fraction.filter(|remaining| (0.0..=1.0).contains(remaining))?;
            let used_percent = if remaining == 0.0 { 100.0 } else {
                ((1.0 - remaining) * 100.0).min(f64::from_bits(100.0_f64.to_bits() - 1))
            };
            let resets_at = raw
                .reset_time
                .as_deref()
                .and_then(|value| Instant::parse(value).ok())
                .filter(|instant| instant.is_after(&Instant::EPOCH));
            buckets.push(AntigravityUsageBucket {
                id: raw.id,
                group: group.name.clone(),
                name: raw.name,
                window: raw.window,
                used_percent,
                resets_at,
            });
        }
    }
    Some(buckets)
}

fn usage_settings(path: &Path) -> Option<UsageSettings> {
    let settings: UsageSettings = match fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes).ok()?,
        Err(failure) if failure.kind() == std::io::ErrorKind::NotFound => UsageSettings::default(),
        Err(failure) => {
            debug!(%failure, "Could not read Antigravity quota settings");
            return None;
        }
    };
    if !settings.model_provider.is_empty() {
        return None;
    }
    Some(settings)
}

fn mcp_registered(config_home: &Path, endpoint: &str) -> bool {
    let Ok(text) = fs::read_to_string(config_home.join("mcp_config.json")) else {
        return false;
    };
    let Ok(root) = serde_json::from_str::<Value>(&text) else {
        return false;
    };
    let Some(entry) = root.get("mcpServers").and_then(|servers| servers.get(SERVER_NAME)) else {
        return false;
    };
    if entry.get("disabled").and_then(Value::as_bool) == Some(true) {
        return false;
    }
    let url = entry
        .get("url")
        .or_else(|| entry.get("serverUrl"))
        .and_then(Value::as_str);
    url == Some(endpoint)
}

#[cfg(test)]
#[path = "../../tests/unit/antigravity/antigravity_integration_tests.rs"]
mod tests;
