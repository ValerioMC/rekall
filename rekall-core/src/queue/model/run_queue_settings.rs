use rekall_store::run_queue::PARALLEL_SESSIONS_MIN;
use rekall_store::SessionKind;

pub struct RunQueueSettings<'a> {
    pub ceiling_percent: Option<i32>,
    pub auto_switch_provider: Option<bool>,
    pub skip_permissions: bool,
    pub model: Option<&'a str>,
    pub effort: Option<&'a str>,
    pub session_kind: SessionKind,
    pub parallel_sessions: i32,
}

impl Default for RunQueueSettings<'_> {
    fn default() -> Self {
        Self {
            ceiling_percent: None,
            auto_switch_provider: None,
            skip_permissions: false,
            model: None,
            effort: None,
            session_kind: SessionKind::Terminal,
            parallel_sessions: PARALLEL_SESSIONS_MIN,
        }
    }
}
