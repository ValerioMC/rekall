use std::sync::Arc;

use rekall_core::antigravity::{AntigravityClient, AntigravityModel, AntigravitySetup, AntigravityUsage};
use rekall_kernel::Result;

#[derive(Clone)]
pub struct AntigravityService {
    client: Arc<dyn AntigravityClient>,
}

impl AntigravityService {
    pub fn new(client: Arc<dyn AntigravityClient>) -> Self {
        Self { client }
    }

    pub async fn models(&self) -> Result<Vec<AntigravityModel>> {
        self.client.models().await
    }

    pub async fn usage(&self, refresh: bool) -> AntigravityUsage {
        self.client.usage(refresh).await
    }

    pub async fn setup(&self) -> Result<AntigravitySetup> {
        self.client.setup().await
    }

    pub async fn install(&self) -> Result<AntigravitySetup> {
        self.client.install().await
    }
}

#[cfg(test)]
#[path = "../../../tests/unit/antigravity/service/antigravity_service_tests.rs"]
mod tests;
