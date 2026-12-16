use std::sync::{Arc, Mutex};

use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::http::{header, StatusCode};
use axum::routing::get;
use axum::Router;
use rekall_core::chat::{ChatCall, InMemoryChatPipe};
use rekall_core::claude::{InMemoryTerminalHost, SessionKind, TerminalListener, TerminalPipe, TerminalTarget, TerminalView};
use rekall_core::events::EventBus;
use rekall_core::preview::PreviewHost;
use rekall_infra::preview::LocalPreviewHost;
use rekall_kernel::{Id, Instant, RekallError, Result};
use serde_json::json;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

#[derive(Default)]
struct RecordingTerminalPipe {
    writes: Mutex<Vec<(Id, Vec<u8>)>>,
}

impl TerminalPipe for RecordingTerminalPipe {
    fn attach(&self, _id: Id, _listener: Arc<dyn TerminalListener>) -> Result<(TerminalView, u64)> {
        Err(RekallError::conflict("unused in preview proxy test"))
    }

    fn detach(&self, _id: Id, _token: u64) {}

    fn write(&self, id: Id, data: &[u8]) -> Result<()> {
        self.writes.lock().expect("never poisoned").push((id, data.to_vec()));
        Ok(())
    }

    fn resize(&self, _id: Id, _columns: i64, _rows: i64) {}
}

async fn start_mock_upstream() -> String {
    let router = Router::new()
        .route(
            "/",
            get(|| async {
                (
                    StatusCode::OK,
                    [
                        (header::CONTENT_TYPE, "text/html; charset=utf-8"),
                        (header::CONTENT_SECURITY_POLICY, "default-src 'self'"),
                    ],
                    "<!doctype html><html><body><button id=\"save\">Save</button></body></html>",
                )
            }),
        )
        .route(
            "/app.js",
            get(|| async {
                (
                    StatusCode::OK,
                    [(header::CONTENT_TYPE, "application/javascript")],
                    "console.log('</body> untouched');",
                )
            }),
        )
        .route(
            "/ws",
            get(|ws: WebSocketUpgrade| async move { ws.on_upgrade(echo_ws) }),
        );

    let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind mock upstream");
    let port = listener.local_addr().expect("mock upstream addr").port();
    tokio::spawn(async move {
        axum::serve(listener, router).await.expect("serve mock upstream");
    });
    format!("http://127.0.0.1:{port}")
}

async fn echo_ws(mut socket: WebSocket) {
    while let Some(Ok(msg)) = socket.recv().await {
        if let Message::Text(text) = msg {
            let reply = format!("echo:{text}");
            if socket.send(Message::Text(reply.into())).await.is_err() {
                break;
            }
        }
    }
}

fn fixed_clock() -> rekall_core::Clock {
    Arc::new(|| Instant::from_epoch_millis(1_700_000_000_000).expect("valid epoch millis"))
}

fn build_masked_text_frame(payload: &[u8]) -> Vec<u8> {
    assert!(payload.len() < 126);
    let mask = [0x12u8, 0x34, 0x56, 0x78];
    let mut frame = Vec::with_capacity(6 + payload.len());
    frame.push(0x81); // FIN + text frame
    frame.push(0x80 | (payload.len() as u8)); // masked + len
    frame.extend_from_slice(&mask);
    for (idx, byte) in payload.iter().enumerate() {
        frame.push(byte ^ mask[idx % 4]);
    }
    frame
}

async fn read_unmasked_text_frame(stream: &mut TcpStream) -> String {
    let mut header = [0u8; 2];
    stream.read_exact(&mut header).await.expect("read ws frame header");
    assert_eq!(header[0] & 0x0f, 0x01, "expected text frame");
    let len = (header[1] & 0x7f) as usize;
    let mut payload = vec![0u8; len];
    stream.read_exact(&mut payload).await.expect("read ws frame payload");
    String::from_utf8(payload).expect("utf8 ws payload")
}

#[tokio::test]
async fn preview_proxy_serves_html_assets_websockets_and_dispatches_comments() {
    let upstream_url = start_mock_upstream().await;
    let sessions = Arc::new(InMemoryTerminalHost::new());
    let chat_pipe = Arc::new(InMemoryChatPipe::new());
    let terminal_pipe = Arc::new(RecordingTerminalPipe::default());
    let events = EventBus::new();

    let host = LocalPreviewHost::new(
        sessions.clone(),
        chat_pipe.clone(),
        terminal_pipe,
        events,
        fixed_clock(),
    );

    let task_id = Id::random();
    let project_id = Id::random();
    let preview = host
        .start(task_id, project_id, "RV-311".into(), upstream_url.clone())
        .await
        .expect("start preview proxy");
    assert!(preview.proxy_url.starts_with("http://127.0.0.1:"));

    let client = reqwest::Client::new();

    // 1. HTML gets overlay script injected and CSP stripped; overlay.js is served as JS.
    let html_resp = client.get(format!("{}/", preview.proxy_url)).send().await.expect("get html");
    assert_eq!(html_resp.status(), StatusCode::OK);
    assert!(html_resp.headers().get(header::CONTENT_SECURITY_POLICY).is_none());
    let html_body = html_resp.text().await.expect("html text");
    assert!(html_body.contains(r#"<script src="/__rekall_preview/overlay.js" defer></script></body>"#));

    let overlay_resp = client
        .get(format!("{}/__rekall_preview/overlay.js", preview.proxy_url))
        .send()
        .await
        .expect("get overlay.js");
    assert_eq!(overlay_resp.status(), StatusCode::OK);
    let content_type = overlay_resp
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    assert!(content_type.starts_with("application/javascript"));
    let overlay_js = overlay_resp.text().await.expect("overlay text");
    assert!(overlay_js.contains("__rekall-preview-root"));

    // 2. Non-HTML assets pass through unchanged.
    let js_resp = client.get(format!("{}/app.js", preview.proxy_url)).send().await.expect("get js");
    assert_eq!(js_resp.status(), StatusCode::OK);
    assert_eq!(js_resp.text().await.expect("js text"), "console.log('</body> untouched');");

    // 3. WebSocket upgrade tunnels bidirectionally (HMR path).
    let proxy_addr = preview.proxy_url.trim_start_matches("http://");
    let mut ws_stream = TcpStream::connect(proxy_addr).await.expect("connect proxy ws");
    let handshake = format!(
        "GET /ws HTTP/1.1\r\nHost: {proxy_addr}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n"
    );
    ws_stream.write_all(handshake.as_bytes()).await.expect("write ws handshake");

    let mut resp_buf = Vec::new();
    let mut byte = [0u8; 1];
    while !resp_buf.ends_with(b"\r\n\r\n") {
        ws_stream.read_exact(&mut byte).await.expect("read ws handshake resp");
        resp_buf.push(byte[0]);
    }
    let resp_head = String::from_utf8(resp_buf).expect("utf8 handshake");
    assert!(resp_head.starts_with("HTTP/1.1 101"), "unexpected ws response: {resp_head}");

    ws_stream.write_all(&build_masked_text_frame(b"hmr-ping")).await.expect("write ws msg");
    let echoed = read_unmasked_text_frame(&mut ws_stream).await;
    assert_eq!(echoed, "echo:hmr-ping");
    drop(ws_stream);

    // 4. Comments return 409 when no live session is running on the task.
    let comment_payload = json!({
        "comment": "Make the Save button secondary",
        "element": {
            "selector": "#save",
            "tag": "button",
            "text": "Save",
            "pageUrl": "/",
            "componentHint": "SaveBar",
            "outerHtmlSnippet": "<button id=\"save\">Save</button>",
            "rect": { "x": 10.0, "y": 20.0, "width": 80.0, "height": 32.0 }
        }
    });

    let conflict_resp = client
        .post(format!("{}/__rekall_preview/comments", preview.proxy_url))
        .json(&comment_payload)
        .send()
        .await
        .expect("post comment without session");
    assert_eq!(conflict_resp.status(), StatusCode::CONFLICT);

    // With a live Chat session, comments dispatch to InMemoryChatPipe and increment comments_sent.
    let live_chat = InMemoryTerminalHost::session_on(TerminalTarget::Task(task_id), SessionKind::Chat);
    let chat_id = live_chat.id;
    sessions.add(live_chat.clone());
    chat_pipe.add_session(live_chat);

    let ok_resp = client
        .post(format!("{}/__rekall_preview/comments", preview.proxy_url))
        .json(&comment_payload)
        .send()
        .await
        .expect("post comment with live session");
    assert_eq!(ok_resp.status(), StatusCode::OK);
    let outcome: serde_json::Value = ok_resp.json().await.expect("outcome json");
    assert_eq!(outcome["sessionId"], chat_id.to_string());
    assert_eq!(outcome["sessionKind"], "CHAT");
    assert_eq!(outcome["commentsSent"], 1);

    let calls = chat_pipe.calls();
    assert_eq!(calls.len(), 1);
    match &calls[0] {
        ChatCall::Sent { id, text } => {
            assert_eq!(*id, chat_id);
            assert!(text.contains("Element: #save (button)"));
            assert!(text.contains("Component: SaveBar"));
            assert!(text.contains("Make the Save button secondary"));
        }
        other => panic!("expected ChatCall::Sent, got {other:?}"),
    }

    let status_json: serde_json::Value = client
        .get(format!("{}/__rekall_preview/status", preview.proxy_url))
        .send()
        .await
        .expect("get status")
        .json()
        .await
        .expect("status json");
    assert_eq!(status_json["taskCode"], "RV-311");
    assert_eq!(status_json["commentsSent"], 1);
    assert_eq!(status_json["hasLiveSession"], true);

    host.shutdown().await;
    assert!(host.get(task_id).is_none());
}
