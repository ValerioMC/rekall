use rekall_store::SessionProvider;
use serde::Deserialize;

/// The provider the session opened by a step runs on.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct TaskStepProviderRequest {
    pub provider: Option<SessionProvider>,
}

#[cfg(test)]
#[path = "../../../tests/unit/step/request/task_step_provider_request_tests.rs"]
mod tests;
