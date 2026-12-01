use async_trait::async_trait;
use rekall_kernel::Result;

use crate::antigravity::{AntigravityModel, AntigravitySetup, AntigravityUsage};

#[async_trait]
pub trait AntigravityClient: Send + Sync {
    async fn models(&self) -> Result<Vec<AntigravityModel>>;
    async fn usage(&self, refresh: bool) -> AntigravityUsage;
    async fn setup(&self) -> Result<AntigravitySetup>;
    async fn install(&self) -> Result<AntigravitySetup>;
}
