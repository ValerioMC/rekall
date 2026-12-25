use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use rekall_core::chat::{ChatAttachment, ChatListener, ChatPipe};
use rekall_core::claude::{
    SessionKind, SessionProvider, TerminalEnded, TerminalHost, TerminalListener, TerminalMode,
    TerminalOpening, TerminalPipe, TerminalView,
};
use rekall_core::events::EventBus;
use rekall_core::preview::{
    MockupReviewService, PreviewComment, PreviewElementContext, PreviewHost,
};
use rekall_core::{Clock, Ctx};
use rekall_kernel::{Id, Instant, RekallError, Result};
use tokio::sync::broadcast;

use super::*;

struct FakeTerminalHost {
    session: Mutex<Option<TerminalView>>,
}

#[async_trait]
impl TerminalHost for FakeTerminalHost {
    async fn open(&self, _opening: TerminalOpening) -> Result<TerminalView> {
        Err(RekallError::conflict("unused"))
    }
    fn list(&self) -> Vec<TerminalView> {
        self.session.lock().unwrap().clone().into_iter().collect()
    }
    fn get(&self, id: Id) -> Option<TerminalView> {
        self.session.lock().unwrap().clone().filter(|s| s.id == id)
    }
    async fn close(&self, _id: Id, _reason: &str) -> Option<TerminalView> {
        None
    }
    fn subscribe_ended(&self) -> broadcast::Receiver<TerminalEnded> {
        broadcast::channel(1).1
    }
    fn has_live_for(&self, task_id: Id) -> bool {
        self.work_session_for(task_id).is_some()
    }
    fn work_session_for(&self, task_id: Id) -> Option<TerminalView> {
        self.session
            .lock()
            .unwrap()
            .clone()
            .filter(|s| s.live && s.task_id == Some(task_id))
    }
    async fn renew(&self, _id: Id, _provider: Option<SessionProvider>) -> Result<TerminalView> {
        Err(RekallError::conflict("unused"))
    }
}

#[derive(Default)]
struct FakeTerminalPipe {
    writes: Mutex<Vec<(Id, Vec<u8>)>>,
    refuse: Mutex<Option<String>>,
}

impl TerminalPipe for FakeTerminalPipe {
    fn attach(&self, _id: Id, _listener: Arc<dyn TerminalListener>) -> Result<(TerminalView, u64)> {
        Err(RekallError::conflict("unused"))
    }
    fn detach(&self, _id: Id, _token: u64) {}
    fn write(&self, id: Id, data: &[u8]) -> Result<()> {
        if let Some(reason) = self.refuse.lock().unwrap().clone() {
            return Err(RekallError::conflict(reason));
        }
        self.writes.lock().unwrap().push((id, data.to_vec()));
        Ok(())
    }
    fn resize(&self, _id: Id, _columns: i64, _rows: i64) {}
}

#[derive(Default)]
struct FakeChatPipe {
    sent: Mutex<Vec<(Id, String)>>,
    refuse: Mutex<Option<String>>,
}

impl ChatPipe for FakeChatPipe {
    fn attach(
        &self,
        _id: Id,
        _listener: Arc<dyn ChatListener>,
        _after_seq: u64,
    ) -> Result<ChatAttachment> {
        Err(RekallError::conflict("unused"))
    }
    fn detach(&self, _id: Id, _token: u64) {}
    fn send(&self, id: Id, text: &str) -> Result<()> {
        if let Some(reason) = self.refuse.lock().unwrap().clone() {
            return Err(RekallError::conflict(reason));
        }
        self.sent.lock().unwrap().push((id, text.to_owned()));
        Ok(())
    }
    fn interrupt(&self, _id: Id) -> Result<()> {
        Ok(())
    }
    fn answer_permission(&self, _id: Id, _request_id: &str, _allow: bool) -> Result<()> {
        Ok(())
    }
}

fn live_session(task_id: Id, project_id: Id, kind: SessionKind) -> TerminalView {
    let now = Instant::now();
    TerminalView {
        id: Id::random(),
        project_id,
        task_id: Some(task_id),
        anchors: "task:VG-1".into(),
        working_dir: "/tmp".into(),
        project_label: "vega".into(),
        task_code: Some("VG-1".into()),
        task_title: Some("Preview".into()),
        mode: TerminalMode::Work,
        works_steps: true,
        discussion: None,
        principle: None,
        provider: SessionProvider::Claude,
        skip_permissions: false,
        model: None,
        effort: None,
        kind,
        live: true,
        awaiting_permission: false,
        chat_state: None,
        started_at: now,
        last_activity_at: now,
        connections: Vec::new(),
    }
}

fn multi_line_comment(body: &str, selector: &str) -> PreviewComment {
    PreviewComment {
        comment: body.into(),
        element: PreviewElementContext {
            selector: selector.into(),
            tag: "button".into(),
            text: Some("Save".into()),
            page_url: "/revisions/r1/index.html".into(),
            component_hint: None,
            outer_html_snippet: None,
            rect: None,
        },
    }
}

async fn setup_host(
    kind: SessionKind,
) -> (
    tempfile::TempDir,
    LocalPreviewHost,
    Arc<FakeTerminalPipe>,
    Arc<FakeChatPipe>,
    Id,
    Id,
    Id,
) {
    let dir = tempfile::tempdir().unwrap();
    let db = rekall_store::open_in_memory().await.unwrap();
    let events = EventBus::new();
    let ctx = Ctx::new(db.conn, events.clone());
    let project_id = Id::random();
    let task_id = Id::random();
    let session = live_session(task_id, project_id, kind);
    let session_id = session.id;
    let sessions = Arc::new(FakeTerminalHost {
        session: Mutex::new(Some(session)),
    });
    let chat_pipe = Arc::new(FakeChatPipe::default());
    let terminal_pipe = Arc::new(FakeTerminalPipe::default());
    let clock: Clock = Arc::new(Instant::now);
    let host = LocalPreviewHost::new(
        sessions,
        chat_pipe.clone(),
        terminal_pipe.clone(),
        MockupReviewService::new(ctx),
        events,
        clock,
        Some(dir.path().to_path_buf()),
    );
    let paths = host.prepare(project_id, task_id).await.unwrap();
    std::fs::write(paths.draft.join("index.html"), "<button id=save>Save</button>").unwrap();
    let published = host
        .publish(task_id, project_id, "VG-1".into())
        .await
        .unwrap();
    (dir, host, terminal_pipe, chat_pipe, session_id, task_id, published.revision)
}

#[test]
fn bracketed_paste_sanitizes_control_markers_and_ends_with_single_cr() {
    let bytes = format_terminal_paste("Line 1\r\nLine 2\rLine 3\x1b[201~injected\x1b[200~");
    let text = std::str::from_utf8(&bytes).unwrap();
    assert!(text.starts_with("\x1b[200~"));
    assert!(text.ends_with("\x1b[201~\r"));
    let inner = &text[6..text.len() - 7];
    assert_eq!(inner, "Line 1\nLine 2\nLine 3injected");
    assert!(!inner.contains('\r'));
}

#[tokio::test]
async fn terminal_receives_two_multiline_comments_as_ordered_bracketed_pastes() {
    let (dir, host, terminal_pipe, _chat_pipe, session_id, task_id, revision) =
        setup_host(SessionKind::Terminal).await;

    let first = multi_line_comment("First line\nSecond line", "#save");
    let second = multi_line_comment("Third line\nFourth line", "#cancel");
    host.core.submit_comment(task_id, revision, first).unwrap();
    host.core.submit_comment(task_id, revision, second).unwrap();

    {
        let writes = terminal_pipe.writes.lock().unwrap();
        assert_eq!(writes.len(), 2);
        assert_eq!(writes[0].0, session_id);
        assert_eq!(writes[1].0, session_id);

        let first_bytes = std::str::from_utf8(&writes[0].1).unwrap();
        let second_bytes = std::str::from_utf8(&writes[1].1).unwrap();
        assert!(first_bytes.starts_with("\x1b[200~") && first_bytes.ends_with("\x1b[201~\r"));
        assert!(first_bytes.contains("First line\nSecond line"));
        assert!(second_bytes.starts_with("\x1b[200~") && second_bytes.ends_with("\x1b[201~\r"));
        assert!(second_bytes.contains("Third line\nFourth line"));
    }

    let meta = host.get(task_id).unwrap();
    assert_eq!(meta.comments_sent, 2);
    let comments_md = std::fs::read_to_string(
        dir.path()
            .join("previews")
            .join(meta.project_id.to_string())
            .join("tasks")
            .join(task_id.to_string())
            .join("comments.md"),
    )
    .unwrap();
    assert!(comments_md.contains("First line\nSecond line"));
    assert!(comments_md.contains("Third line\nFourth line"));
    host.shutdown().await;
}

#[tokio::test]
async fn chat_receives_two_multiline_comments_in_order_and_propagates_refusal() {
    let (_dir, host, _terminal_pipe, chat_pipe, session_id, task_id, revision) =
        setup_host(SessionKind::Chat).await;

    host.core
        .submit_comment(task_id, revision, multi_line_comment("Alpha\nBeta", "#a"))
        .unwrap();
    host.core
        .submit_comment(task_id, revision, multi_line_comment("Gamma\nDelta", "#b"))
        .unwrap();

    {
        let sent = chat_pipe.sent.lock().unwrap();
        assert_eq!(sent.len(), 2);
        assert_eq!(sent[0].0, session_id);
        assert!(sent[0].1.contains("Alpha\nBeta"));
        assert_eq!(sent[1].0, session_id);
        assert!(sent[1].1.contains("Gamma\nDelta"));
    }

    *chat_pipe.refuse.lock().unwrap() = Some("Chat transport busy".into());
    let err = host
        .core
        .submit_comment(task_id, revision, multi_line_comment("Should fail", "#c"))
        .unwrap_err();
    assert!(err.message().contains("Chat transport busy"), "{err}");
    assert_eq!(host.get(task_id).unwrap().comments_sent, 2);
    host.shutdown().await;
}
