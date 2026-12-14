use serde::Deserialize;

use super::{WireBlocks, WireControlRequest, WireLocalCommand, WireResult, WireStreamEvent, WireSystem, WireToolUseResult};

/// One line of `claude`'s stdout, by its `type`. A type Rekall does not read is `Other`.
#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub(in crate::chat) enum WireLine {
    System(WireSystem),
    StreamEvent {
        event: WireStreamEvent,
        #[serde(default)]
        parent_tool_use_id: Option<String>,
    },
    Assistant {
        message: WireMessage,
        #[serde(default)]
        parent_tool_use_id: Option<String>,
        local_command_source: Option<String>,
        local_command_run: Option<WireLocalCommand>,
    },
    User {
        message: WireMessage,
        #[serde(default, rename = "isReplay")]
        is_replay: bool,
        #[serde(default)]
        tool_use_result: Option<WireToolUseResult>,
        #[serde(default)]
        parent_tool_use_id: Option<String>,
    },
    Result(WireResult),
    RateLimitEvent {
        session_id: Option<String>,
        rate_limit_info: WireRateLimit,
    },
    ControlRequest {
        request_id: String,
        request: WireControlRequest,
    },
    ConversationReset {},
    #[serde(other)]
    Other,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(in crate::chat) struct WireRateLimit {
    pub(in crate::chat) status: Option<RateLimitStatus>,
    pub(in crate::chat) resets_at: Option<i64>,
    pub(in crate::chat) error_code: Option<RateLimitCode>,
}

impl WireRateLimit {
    pub(in crate::chat) fn quota_rejected(&self) -> bool {
        matches!(self.status, Some(RateLimitStatus::Rejected))
            && matches!(self.error_code, Some(RateLimitCode::CreditsRequired))
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
pub(in crate::chat) enum RateLimitStatus {
    Rejected,
    #[serde(other)]
    Other,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
pub(in crate::chat) enum RateLimitCode {
    CreditsRequired,
    #[serde(other)]
    Other,
}

#[derive(Debug, Deserialize)]
pub(in crate::chat) struct WireMessage {
    pub(in crate::chat) id: Option<String>,
    pub(in crate::chat) content: WireBlocks,
}
