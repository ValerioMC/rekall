use std::sync::Arc;

use axum::body::{to_bytes, Body};
use axum::extract::{Request, State};
use axum::http::{header, HeaderMap, HeaderName, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{any, get, post};
use axum::{Json, Router};
use hyper_util::rt::TokioIo;
use rekall_core::preview::{PreviewComment, PreviewCommentOutcome};
use rekall_kernel::{InternalFailure, RekallError, Result};
use serde::Serialize;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::oneshot;
use tokio::task::JoinHandle;
use tracing::debug;

use super::html_inject::inject_overlay_script;

const OVERLAY_JS: &str = include_str!("overlay.js");
const MAX_REQUEST_BODY_BYTES: usize = 64 * 1024 * 1024;
const MAX_UPGRADE_HEAD_BYTES: usize = 64 * 1024;
const HOP_BY_HOP_HEADERS: [&str; 8] = [
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailers",
    "transfer-encoding",
    "upgrade",
];

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ProxyStatus {
    pub task_code: String,
    pub target_url: String,
    pub comments_sent: u64,
    pub has_live_session: bool,
}

pub(crate) trait ProxyBridge: Send + Sync {
    fn status(&self) -> ProxyStatus;
    fn submit_comment(&self, comment: PreviewComment) -> Result<PreviewCommentOutcome>;
}

pub(crate) struct RunningProxy {
    pub target_url: String,
    pub proxy_url: String,
    shutdown: Option<oneshot::Sender<()>>,
    task: JoinHandle<()>,
}

impl RunningProxy {
    pub(crate) async fn shutdown(mut self) {
        if let Some(tx) = self.shutdown.take() {
            let _ = tx.send(());
        }
        let _ = self.task.await;
    }
}

#[derive(Clone)]
struct ProxyState {
    target_origin: String,
    upstream_authority: String,
    upstream_tcp_addr: String,
    proxy_url: String,
    client: reqwest::Client,
    bridge: Arc<dyn ProxyBridge>,
}

#[derive(Serialize)]
struct ErrorBody {
    message: String,
}

/// Spawns an ephemeral loopback (`127.0.0.1:0`) reverse proxy in front of `target_url`.
pub(crate) async fn start_proxy(
    target_url: &str,
    client: reqwest::Client,
    bridge: Arc<dyn ProxyBridge>,
) -> Result<RunningProxy> {
    let target = parse_upstream(target_url)?;
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .map_err(|err| RekallError::internal(InternalFailure::Io, format!("bind preview proxy: {err}")))?;
    let addr = listener
        .local_addr()
        .map_err(|err| RekallError::internal(InternalFailure::Io, format!("preview proxy addr: {err}")))?;
    let proxy_url = format!("http://127.0.0.1:{}", addr.port());

    let state = ProxyState {
        target_origin: target.origin,
        upstream_authority: target.authority,
        upstream_tcp_addr: target.tcp_addr,
        proxy_url: proxy_url.clone(),
        client,
        bridge,
    };

    let router = Router::new()
        .route("/__rekall_preview/overlay.js", get(serve_overlay_js))
        .route("/__rekall_preview/status", get(serve_status))
        .route("/__rekall_preview/comments", post(handle_comment))
        .fallback(any(proxy_request))
        .with_state(state);

    let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();
    let task = tokio::spawn(async move {
        let server = axum::serve(listener, router).with_graceful_shutdown(async move {
            let _ = shutdown_rx.await;
        });
        if let Err(err) = server.await {
            debug!(%err, "preview proxy server exited with error");
        }
    });

    Ok(RunningProxy {
        target_url: target_url.to_string(),
        proxy_url,
        shutdown: Some(shutdown_tx),
        task,
    })
}

async fn serve_overlay_js() -> Response {
    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "application/javascript; charset=utf-8"),
            (header::CACHE_CONTROL, "no-cache"),
        ],
        OVERLAY_JS,
    )
        .into_response()
}

async fn serve_status(State(state): State<ProxyState>) -> Json<ProxyStatus> {
    Json(state.bridge.status())
}

async fn handle_comment(
    State(state): State<ProxyState>,
    payload: std::result::Result<Json<PreviewComment>, axum::extract::rejection::JsonRejection>,
) -> Response {
    let Json(comment) = match payload {
        Ok(json) => json,
        Err(rejection) => {
            return (StatusCode::BAD_REQUEST, Json(ErrorBody { message: rejection.body_text() })).into_response();
        }
    };
    match state.bridge.submit_comment(comment) {
        Ok(outcome) => (StatusCode::OK, Json(outcome)).into_response(),
        Err(err) => error_response(err),
    }
}

fn error_response(err: RekallError) -> Response {
    let status = match &err {
        RekallError::IllegalArgument(_) => StatusCode::BAD_REQUEST,
        RekallError::NotFound(_) | RekallError::UnknownAnchor(_) => StatusCode::NOT_FOUND,
        RekallError::Conflict(_) | RekallError::AmbiguousAnchor { .. } | RekallError::Integrity(_) => {
            StatusCode::CONFLICT
        }
        RekallError::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
    };
    (status, Json(ErrorBody { message: err.message().to_string() })).into_response()
}

async fn proxy_request(State(state): State<ProxyState>, mut req: Request) -> Response {
    if is_upgrade_request(req.headers()) {
        return tunnel_upgrade(state, &mut req).await;
    }
    forward_http(state, req).await
}

fn is_upgrade_request(headers: &HeaderMap) -> bool {
    if !headers.contains_key(header::UPGRADE) {
        return false;
    }
    headers
        .get_all(header::CONNECTION)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .any(|v| v.split(',').any(|token| token.trim().eq_ignore_ascii_case("upgrade")))
}

async fn tunnel_upgrade(state: ProxyState, req: &mut Request) -> Response {
    let on_upgrade = hyper::upgrade::on(&mut *req);
    let mut upstream = match TcpStream::connect(&state.upstream_tcp_addr).await {
        Ok(stream) => stream,
        Err(err) => {
            return (StatusCode::BAD_GATEWAY, format!("Preview upstream unreachable: {err}")).into_response();
        }
    };

    let raw_request = build_upgrade_request(req, &state.upstream_authority);
    if let Err(err) = upstream.write_all(&raw_request).await {
        return (StatusCode::BAD_GATEWAY, format!("Failed to forward upgrade request: {err}")).into_response();
    }

    let (status, headers, leftover) = match read_upgrade_response(&mut upstream).await {
        Ok(parsed) => parsed,
        Err(err) => {
            return (StatusCode::BAD_GATEWAY, format!("Invalid upstream upgrade response: {err}")).into_response();
        }
    };

    let mut builder = Response::builder().status(status);
    for (name, value) in &headers {
        builder = builder.header(name, value);
    }

    if status == StatusCode::SWITCHING_PROTOCOLS {
        tokio::spawn(async move {
            match on_upgrade.await {
                Ok(upgraded) => {
                    let mut client = TokioIo::new(upgraded);
                    if !leftover.is_empty() {
                        if let Err(err) = client.write_all(&leftover).await {
                            debug!(%err, "preview ws initial flush failed");
                            return;
                        }
                    }
                    if let Err(err) = tokio::io::copy_bidirectional(&mut client, &mut upstream).await {
                        debug!(%err, "preview ws tunnel closed");
                    }
                }
                Err(err) => debug!(%err, "preview client upgrade failed"),
            }
        });
        builder.body(Body::empty()).unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
    } else {
        builder.body(Body::from(leftover)).unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
    }
}

fn build_upgrade_request(req: &Request, upstream_authority: &str) -> Vec<u8> {
    let path_and_query = req.uri().path_and_query().map(|pq| pq.as_str()).unwrap_or("/");
    let mut buf = Vec::with_capacity(512);
    buf.extend_from_slice(req.method().as_str().as_bytes());
    buf.extend_from_slice(b" ");
    buf.extend_from_slice(path_and_query.as_bytes());
    buf.extend_from_slice(b" HTTP/1.1\r\nHost: ");
    buf.extend_from_slice(upstream_authority.as_bytes());
    buf.extend_from_slice(b"\r\n");
    for (name, value) in req.headers() {
        if name == header::HOST {
            continue;
        }
        buf.extend_from_slice(name.as_str().as_bytes());
        buf.extend_from_slice(b": ");
        buf.extend_from_slice(value.as_bytes());
        buf.extend_from_slice(b"\r\n");
    }
    buf.extend_from_slice(b"\r\n");
    buf
}

async fn read_upgrade_response(
    upstream: &mut TcpStream,
) -> std::result::Result<(StatusCode, Vec<(HeaderName, HeaderValue)>, Vec<u8>), String> {
    let mut buf = Vec::with_capacity(1024);
    let mut chunk = [0u8; 1024];
    let head_end = loop {
        if let Some(pos) = find_header_end(&buf) {
            break pos;
        }
        if buf.len() >= MAX_UPGRADE_HEAD_BYTES {
            return Err("upgrade response headers exceeded limit".into());
        }
        let read = upstream.read(&mut chunk).await.map_err(|err| err.to_string())?;
        if read == 0 {
            return Err("upstream closed connection before completing upgrade".into());
        }
        buf.extend_from_slice(&chunk[..read]);
    };

    let head = std::str::from_utf8(&buf[..head_end]).map_err(|err| err.to_string())?;
    let leftover = buf[head_end + 4..].to_vec();
    let mut lines = head.split("\r\n");
    let status_line = lines.next().ok_or_else(|| "missing status line".to_string())?;
    let code: u16 = status_line
        .split_whitespace()
        .nth(1)
        .ok_or_else(|| "missing status code".to_string())?
        .parse()
        .map_err(|_| "invalid status code".to_string())?;
    let status = StatusCode::from_u16(code).map_err(|_| "out-of-range status code".to_string())?;

    let mut headers = Vec::new();
    for line in lines {
        if let Some((name, value)) = line.split_once(':') {
            if let (Ok(hname), Ok(hval)) = (
                HeaderName::from_bytes(name.trim().as_bytes()),
                HeaderValue::from_str(value.trim()),
            ) {
                headers.push((hname, hval));
            }
        }
    }
    Ok((status, headers, leftover))
}

fn find_header_end(buf: &[u8]) -> Option<usize> {
    buf.windows(4).position(|window| window == b"\r\n\r\n")
}

async fn forward_http(state: ProxyState, req: Request) -> Response {
    let (parts, body) = req.into_parts();
    let path_and_query = parts.uri.path_and_query().map(|pq| pq.as_str()).unwrap_or("/");
    let upstream_url = format!("{}{}", state.target_origin, path_and_query);

    let Ok(method) = reqwest::Method::from_bytes(parts.method.as_str().as_bytes()) else {
        return StatusCode::BAD_REQUEST.into_response();
    };
    let accepts_html = parts
        .headers
        .get(header::ACCEPT)
        .and_then(|v| v.to_str().ok())
        .map(|v| v.contains("text/html") || v.contains("*/*"))
        .unwrap_or(true);

    let mut outgoing = state.client.request(method, &upstream_url);
    for (name, value) in &parts.headers {
        let lower = name.as_str();
        if lower == "host" || is_hop_by_hop(lower) {
            continue;
        }
        if accepts_html && lower == "accept-encoding" {
            continue;
        }
        outgoing = outgoing.header(name.as_str(), value.as_bytes());
    }

    let body_bytes = match to_bytes(body, MAX_REQUEST_BODY_BYTES).await {
        Ok(bytes) => bytes,
        Err(err) => {
            return (StatusCode::BAD_REQUEST, format!("Failed to read request body: {err}")).into_response();
        }
    };
    if !body_bytes.is_empty() {
        outgoing = outgoing.body(body_bytes);
    }

    let upstream_resp = match outgoing.send().await {
        Ok(resp) => resp,
        Err(err) => {
            return (StatusCode::BAD_GATEWAY, format!("Preview upstream unreachable: {err}")).into_response();
        }
    };

    let status = StatusCode::from_u16(upstream_resp.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
    let resp_headers = upstream_resp.headers().clone();
    let is_html = resp_headers
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(|v| v.trim().to_ascii_lowercase().starts_with("text/html"))
        .unwrap_or(false);

    let resp_bytes = match upstream_resp.bytes().await {
        Ok(bytes) => bytes,
        Err(err) => {
            return (StatusCode::BAD_GATEWAY, format!("Failed to read upstream response: {err}")).into_response();
        }
    };

    let mut builder = Response::builder().status(status);
    for (name, value) in &resp_headers {
        let lower = name.as_str();
        if is_hop_by_hop(lower) {
            continue;
        }
        if is_html
            && matches!(
                lower,
                "content-security-policy" | "content-security-policy-report-only" | "content-length" | "content-encoding"
            )
        {
            continue;
        }
        if lower == "location" {
            if let Ok(loc) = value.to_str() {
                if let Some(rest) = loc.strip_prefix(&state.target_origin) {
                    let rewritten = format!("{}{}", state.proxy_url, rest);
                    if let Ok(val) = HeaderValue::from_str(&rewritten) {
                        builder = builder.header(header::LOCATION, val);
                        continue;
                    }
                }
            }
        }
        if let (Ok(hname), Ok(hval)) = (HeaderName::from_bytes(lower.as_bytes()), HeaderValue::from_bytes(value.as_bytes())) {
            builder = builder.header(hname, hval);
        }
    }

    let final_body = if is_html {
        let html = String::from_utf8_lossy(&resp_bytes);
        Body::from(inject_overlay_script(&html))
    } else {
        Body::from(resp_bytes)
    };

    builder.body(final_body).unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

fn is_hop_by_hop(name: &str) -> bool {
    HOP_BY_HOP_HEADERS.contains(&name)
}

struct UpstreamTarget {
    origin: String,
    authority: String,
    tcp_addr: String,
}

fn parse_upstream(target_url: &str) -> Result<UpstreamTarget> {
    let (scheme, rest) = target_url
        .split_once("://")
        .ok_or_else(|| RekallError::illegal("Preview URL must include a scheme."))?;
    let authority = match rest.find(['/', '?', '#']) {
        Some(idx) => &rest[..idx],
        None => rest,
    };
    if authority.is_empty() {
        return Err(RekallError::illegal("Preview URL is missing its host."));
    }
    let default_port = if scheme.eq_ignore_ascii_case("https") { 443 } else { 80 };
    let has_port = if authority.starts_with('[') {
        authority.find(']').and_then(|close| authority.get(close + 1..)).is_some_and(|after| after.starts_with(':'))
    } else {
        authority.contains(':')
    };
    let tcp_addr = if has_port { authority.to_string() } else { format!("{authority}:{default_port}") };
    Ok(UpstreamTarget {
        origin: format!("{}://{authority}", scheme.to_ascii_lowercase()),
        authority: authority.to_string(),
        tcp_addr,
    })
}
