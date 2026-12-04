use rekall_kernel::{Instant, RekallError, Result};
use rekall_store::TaskStepState;
use serde::Deserialize;

#[derive(Clone, Debug, Deserialize)]
#[serde(tag = "action", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum ClaimDecision {
    Accept { revision: Instant },
    SendBack { revision: Instant, feedback: Option<String> },
    Undo {
        revision: Instant,
        outcome: ReviewOutcome,
        claimed_at: Option<Instant>,
        running_at: Option<Instant>,
    },
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ReviewOutcome {
    Accepted,
    SentBack,
}

impl ClaimDecision {
    pub fn check(&self, state: TaskStepState, updated_at: Instant) -> Result<()> {
        let (expected_state, revision) = match *self {
            Self::Accept { revision } | Self::SendBack { revision, .. } => (TaskStepState::Claimed, revision),
            Self::Undo { revision, outcome: ReviewOutcome::Accepted, .. } => (TaskStepState::Done, revision),
            Self::Undo { revision, outcome: ReviewOutcome::SentBack, .. } => (TaskStepState::Open, revision),
        };
        if state != expected_state || updated_at != revision {
            return Err(RekallError::conflict("This work has changed since you opened it. Review its current state."));
        }
        Ok(())
    }
}
