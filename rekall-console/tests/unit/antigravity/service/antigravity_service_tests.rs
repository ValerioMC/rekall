use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use async_trait::async_trait;
use rekall_core::antigravity::{AntigravityClient, AntigravityModel, AntigravitySetup, AntigravityUsage};
use rekall_kernel::Result;

use super::AntigravityService;

struct FakeAntigravity {
    refreshed: AtomicBool,
}

#[async_trait]
impl AntigravityClient for FakeAntigravity {
    async fn models(&self) -> Result<Vec<AntigravityModel>> {
        Ok(vec![AntigravityModel {
            model: "gemini-4-neon-high".into(),
            display_name: "Gemini 4 Neon (High)".into(),
        }])
    }

    async fn usage(&self, refresh: bool) -> AntigravityUsage {
        self.refreshed.store(refresh, Ordering::SeqCst);
        AntigravityUsage::Unavailable
    }

    async fn setup(&self) -> Result<AntigravitySetup> {
        Ok(AntigravitySetup::NotConnected)
    }

    async fn install(&self) -> Result<AntigravitySetup> {
        Ok(AntigravitySetup::Connected)
    }
}

#[tokio::test]
async fn delegates_models_usage_setup_and_install_to_the_port() {
    let client = Arc::new(FakeAntigravity { refreshed: AtomicBool::new(false) });
    let service = AntigravityService::new(client.clone());

    let models = service.models().await.unwrap();
    assert_eq!(models.len(), 1);
    assert_eq!(models[0].model, "gemini-4-neon-high");
    assert_eq!(service.usage(true).await, AntigravityUsage::Unavailable);
    assert!(client.refreshed.load(Ordering::SeqCst));
    assert_eq!(service.setup().await.unwrap(), AntigravitySetup::NotConnected);
    assert_eq!(service.install().await.unwrap(), AntigravitySetup::Connected);
}
