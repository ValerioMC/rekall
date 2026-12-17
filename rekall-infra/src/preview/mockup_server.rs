use std::sync::{Arc, Mutex, MutexGuard};

use async_trait::async_trait;
use axum::extract::{DefaultBodyLimit, FromRequest, Path, Request, State};
use axum::http::{header, HeaderMap, HeaderName, HeaderValue, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Redirect, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use lol_html::errors::RewritingError;
use lol_html::html_content::Element;
use lol_html::{element, rewrite_str, RewriteStrSettings};
use rekall_core::preview::{format_preview_comment, PreviewComment, PreviewCommentOutcome};
use rekall_kernel::{Id, InternalFailure, RekallError, Result};
use serde::{Deserialize, Serialize};
use tokio::net::TcpListener;
use tokio::sync::oneshot;
use tokio::task::JoinHandle;

use super::MockupSnapshot;

const OVERLAY_PATH: &str = "/__rekall_preview/overlay.js";
const OVERLAY_JS: &str = include_str!("mockup_overlay.js");
const MAX_COMMENT_BYTES: usize = 32 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MockupSessionStatus {
    pub task_code: String,
    pub comments_sent: u64,
    pub has_live_session: bool,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MockupApprovalOutcome {
    pub task_code: String,
    pub revision: Id,
    pub approved_path: String,
    pub comments_sent: u64,
}

#[async_trait]
pub trait MockupBridge: Send + Sync {
    fn status(&self) -> MockupSessionStatus;
    fn submit_comment(&self, revision: Id, comment: PreviewComment) -> Result<PreviewCommentOutcome>;
    async fn approve(&self, revision: Id, snapshot: MockupSnapshot) -> Result<MockupApprovalOutcome>;
}

pub struct MockupServer {
    state: Arc<ServerState>,
    shutdown: Option<oneshot::Sender<()>>,
    task: Option<JoinHandle<()>>,
}

impl MockupServer {
    pub async fn start(snapshot: MockupSnapshot, bridge: Arc<dyn MockupBridge>) -> Result<Self> {
        let publication = Publication::new(snapshot)?;
        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .map_err(server_io_failure)?;
        let authority = listener
            .local_addr()
            .map_err(server_io_failure)?
            .to_string();
        let state = Arc::new(ServerState {
            browser_url: format!("http://{authority}"),
            authority,
            publication: Mutex::new(Some(Arc::new(publication))),
            bridge,
        });

        let router = routes(state.clone());
        let (shutdown, stopped) = oneshot::channel::<()>();
        let task = tokio::spawn(async move {
            let server = axum::serve(listener, router).with_graceful_shutdown(async move {
                let _ = stopped.await;
            });
            if let Err(error) = server.await {
                tracing::error!(%error, "mockup listener failed");
            }
        });
        Ok(Self {
            state,
            shutdown: Some(shutdown),
            task: Some(task),
        })
    }

    pub fn browser_url(&self) -> &str {
        &self.state.browser_url
    }

    pub fn revision(&self) -> Result<Id> {
        Ok(self.state.current()?.revision)
    }

    pub fn publish(&self, snapshot: MockupSnapshot) -> Result<Id> {
        self.publish_with(snapshot, |revision| revision)
    }

    pub(super) fn publish_with<T>(&self, snapshot: MockupSnapshot, published: impl FnOnce(Id) -> T) -> Result<T> {
        let publication = Publication::new(snapshot)?;
        let mut current = self.state.lock()?;
        if current.is_none() {
            return Err(stopped_preview());
        }
        let revision = publication.revision;
        *current = Some(Arc::new(publication));
        Ok(published(revision))
    }

    pub async fn shutdown(mut self) {
        self.stop_listener();
        if let Some(task) = self.task.take() {
            if let Err(error) = task.await {
                tracing::warn!(%error, "mockup listener shutdown failed");
            }
        }
    }

    pub(super) fn stop_listener(&mut self) {
        if let Some(shutdown) = self.shutdown.take() {
            match self.state.lock() {
                Ok(mut current) => *current = None,
                Err(error) => tracing::error!(%error, "mockup publication could not be cleared"),
            }
            let _ = shutdown.send(());
        }
    }
}

impl Drop for MockupServer {
    fn drop(&mut self) {
        self.stop_listener();
    }
}

struct ServerState {
    authority: String,
    browser_url: String,
    publication: Mutex<Option<Arc<Publication>>>,
    bridge: Arc<dyn MockupBridge>,
}

impl ServerState {
    fn lock(&self) -> Result<MutexGuard<'_, Option<Arc<Publication>>>> {
        self.publication.lock().map_err(|error| {
            tracing::error!(%error, "mockup publication lock poisoned");
            RekallError::internal(InternalFailure::Integrity, "Mockup state is unavailable.")
        })
    }

    fn current(&self) -> Result<Arc<Publication>> {
        self.lock()?.clone().ok_or_else(stopped_preview)
    }
}

struct Publication {
    revision: Id,
    snapshot: MockupSnapshot,
}

impl Publication {
    fn new(mut snapshot: MockupSnapshot) -> Result<Self> {
        snapshot.html = isolate_html(snapshot.html())?;
        Ok(Self {
            revision: Id::random(),
            snapshot,
        })
    }

    fn document(&self) -> Response {
        let nonce = Id::random();
        let policy = format!(
            "default-src 'none'; script-src 'nonce-{nonce}'; style-src 'self' 'unsafe-inline'; \
             img-src 'self'; font-src 'self'; media-src 'self'; connect-src 'self'; \
             base-uri 'none'; form-action 'none'; frame-ancestors 'none'; sandbox allow-scripts allow-same-origin"
        );
        let html = format!(
            r#"<!doctype html><script nonce="{nonce}" src="{OVERLAY_PATH}" data-revision="{}" defer></script>{}"#,
            self.revision,
            self.snapshot.html()
        );
        (
            [
                (header::CONTENT_TYPE, "text/html; charset=utf-8"),
                (header::CONTENT_SECURITY_POLICY, policy.as_str()),
            ],
            html,
        )
            .into_response()
    }
}

fn isolate_html(html: &str) -> Result<String> {
    let rules = RewriteStrSettings {
        element_content_handlers: vec![
            element!("script", |_| Err(refused_markup("a `<script>` element"))),
            element!("*", |element| check_element_attributes(element)),
            element!("base, meta[http-equiv]", |element| {
                element.remove();
                Ok(())
            }),
            element!("link", |element| {
                let rel = element.get_attribute("rel").unwrap_or_default();
                if !rel.eq_ignore_ascii_case("stylesheet") && !rel.eq_ignore_ascii_case("icon") {
                    element.remove();
                }
                Ok(())
            }),
            element!("a, area", |element| {
                for attr in ["href", "xlink:href"] {
                    if element
                        .get_attribute(attr)
                        .is_some_and(|href| !href.starts_with('#'))
                    {
                        element.remove_attribute(attr);
                    }
                }
                for attr in ["target", "ping", "download"] {
                    element.remove_attribute(attr);
                }
                Ok(())
            }),
        ],
        ..RewriteStrSettings::new()
    };
    rewrite_str(html, rules).map_err(rewrite_error)
}

fn check_element_attributes(element: &Element<'_, '_>) -> std::result::Result<(), Box<dyn std::error::Error + Send + Sync>> {
    for attr in element.attributes() {
        let name = attr.name();
        if is_event_handler_attr(&name) {
            return Err(refused_markup(&format!("the `{name}` event handler attribute")));
        }
        if is_url_attribute(&name) && is_javascript_url(&attr.value()) {
            return Err(refused_markup(&format!("a `javascript:` URL in `{name}`")));
        }
    }
    Ok(())
}

fn is_event_handler_attr(name: &str) -> bool {
    name.len() > 2
        && name.as_bytes()[..2].eq_ignore_ascii_case(b"on")
        && name.as_bytes()[2..].iter().all(u8::is_ascii_alphabetic)
}

fn is_url_attribute(name: &str) -> bool {
    matches!(
        name.to_ascii_lowercase().as_str(),
        "href"
            | "xlink:href"
            | "src"
            | "action"
            | "formaction"
            | "data"
            | "poster"
            | "cite"
            | "background"
            | "longdesc"
            | "usemap"
            | "profile"
            | "codebase"
    )
}

fn is_javascript_url(value: &str) -> bool {
    let scheme: String = value
        .trim_matches(|character: char| character.is_ascii_control() || character == ' ')
        .chars()
        .filter(|character| !matches!(character, '\t' | '\n' | '\r'))
        .take("javascript:".len())
        .collect();
    scheme.eq_ignore_ascii_case("javascript:")
}

fn refused_markup(found: &str) -> Box<dyn std::error::Error + Send + Sync> {
    format!(
        "Mockup HTML cannot contain {found}. Use HTML and CSS only (show interactive states with radio buttons, `<details>`, or `:target`)."
    )
    .into()
}

fn rewrite_error(error: RewritingError) -> RekallError {
    match error {
        RewritingError::ContentHandlerError(cause) => RekallError::illegal(cause.to_string()),
        _ => RekallError::illegal("The mockup HTML could not be processed for review."),
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct BrowserStatus {
    revision: Id,
    #[serde(flatten)]
    session: MockupSessionStatus,
}

#[derive(Deserialize)]
struct BrowserComment {
    revision: Id,
    #[serde(flatten)]
    comment: PreviewComment,
}

#[derive(Deserialize)]
struct BrowserApprove {
    revision: Id,
}

#[derive(Serialize)]
struct ErrorBody {
    message: String,
}

fn routes(state: Arc<ServerState>) -> Router {
    Router::new()
        .route("/", get(open_mockup))
        .route("/revisions/{revision}/{*path}", get(serve_revision))
        .route("/__rekall_preview/status", get(browser_status))
        .route("/__rekall_preview/comments", post(submit_comment))
        .route("/__rekall_preview/approve", post(approve_mockup))
        .route(OVERLAY_PATH, get(serve_overlay))
        .layer(DefaultBodyLimit::max(MAX_COMMENT_BYTES))
        .with_state(state.clone())
        .layer(middleware::from_fn_with_state(state, enforce_origin))
        .layer(middleware::from_fn(secure_response))
}

async fn enforce_origin(
    State(state): State<Arc<ServerState>>,
    request: Request,
    next: Next,
) -> Response {
    let headers = request.headers();
    let expected_authority = request
        .uri()
        .authority()
        .is_none_or(|authority| authority == state.authority.as_str());
    if !expected_authority || !header_matches(headers, header::HOST, &state.authority) {
        return error_response(StatusCode::FORBIDDEN, "Invalid mockup host.");
    }
    if request.method() == axum::http::Method::POST
        && !header_matches(headers, header::ORIGIN, &state.browser_url)
    {
        return error_response(StatusCode::FORBIDDEN, "Invalid mockup origin.");
    }
    next.run(request).await
}

fn header_matches(headers: &HeaderMap, name: HeaderName, expected: &str) -> bool {
    let values = headers.get_all(name);
    let mut values = values.iter();
    values.next().is_some_and(|value| value == expected) && values.next().is_none()
}

async fn secure_response(request: Request, next: Next) -> Response {
    let mut response = next.run(request).await;
    let headers = response.headers_mut();
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    headers.insert(
        HeaderName::from_static("cross-origin-resource-policy"),
        HeaderValue::from_static("same-origin"),
    );
    headers.insert(
        HeaderName::from_static("cross-origin-opener-policy"),
        HeaderValue::from_static("same-origin"),
    );
    headers.insert(
        HeaderName::from_static("x-dns-prefetch-control"),
        HeaderValue::from_static("off"),
    );
    response
}

async fn open_mockup(State(state): State<Arc<ServerState>>) -> Response {
    match state.current() {
        Ok(publication) => {
            Redirect::temporary(&document_path(publication.revision)).into_response()
        }
        Err(error) => request_error(error),
    }
}

fn document_path(revision: Id) -> String {
    format!("/revisions/{revision}/index.html")
}

async fn serve_revision(
    State(state): State<Arc<ServerState>>,
    Path((revision, path)): Path<(String, String)>,
) -> Response {
    let publication = match state.current() {
        Ok(publication) if revision == publication.revision.to_string() => publication,
        Ok(_) | Err(RekallError::Conflict(_)) => return StatusCode::NOT_FOUND.into_response(),
        Err(error) => return request_error(error),
    };
    if path == "index.html" {
        return publication.document();
    }
    match publication.snapshot.asset(&path) {
        Some(asset) => ([(header::CONTENT_TYPE, asset.mime())], asset.bytes()).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

async fn serve_overlay() -> Response {
    (
        [(
            header::CONTENT_TYPE,
            "application/javascript; charset=utf-8",
        )],
        OVERLAY_JS,
    )
        .into_response()
}

async fn browser_status(State(state): State<Arc<ServerState>>) -> Response {
    match state.current() {
        Ok(publication) => Json(BrowserStatus {
            revision: publication.revision,
            session: state.bridge.status(),
        })
        .into_response(),
        Err(error) => request_error(error),
    }
}

async fn submit_comment(State(state): State<Arc<ServerState>>, request: Request) -> Response {
    let payload = tokio::time::timeout(
        std::time::Duration::from_secs(5),
        Json::<BrowserComment>::from_request(request, &state),
    )
    .await;
    let payload = match payload {
        Ok(Ok(Json(payload))) => payload,
        Ok(Err(rejection)) => {
            return error_response(StatusCode::BAD_REQUEST, rejection.body_text())
        }
        Err(_) => {
            return error_response(
                StatusCode::REQUEST_TIMEOUT,
                "Mockup comment request timed out.",
            )
        }
    };
    match deliver_comment(&state, payload) {
        Ok(outcome) => Json(outcome).into_response(),
        Err(error) => request_error(error),
    }
}

fn deliver_comment(state: &ServerState, payload: BrowserComment) -> Result<PreviewCommentOutcome> {
    let current = state.lock()?;
    let publication = current.as_ref().ok_or_else(stopped_preview)?;
    if publication.revision != payload.revision {
        return Err(RekallError::conflict(
            "A newer mockup revision is available.",
        ));
    }
    validate_comment(publication.revision, &payload.comment)?;
    state.bridge.submit_comment(publication.revision, payload.comment)
}

async fn approve_mockup(State(state): State<Arc<ServerState>>, request: Request) -> Response {
    let payload = tokio::time::timeout(
        std::time::Duration::from_secs(5),
        Json::<BrowserApprove>::from_request(request, &state),
    )
    .await;
    let payload = match payload {
        Ok(Ok(Json(payload))) => payload,
        Ok(Err(rejection)) => {
            return error_response(StatusCode::BAD_REQUEST, rejection.body_text())
        }
        Err(_) => {
            return error_response(
                StatusCode::REQUEST_TIMEOUT,
                "Mockup approval request timed out.",
            )
        }
    };
    let publication = match current_matching_revision(&state, payload.revision) {
        Ok(publication) => publication,
        Err(error) => return request_error(error),
    };
    match state
        .bridge
        .approve(publication.revision, publication.snapshot.clone())
        .await
    {
        Ok(outcome) => Json(outcome).into_response(),
        Err(error) => request_error(error),
    }
}

fn current_matching_revision(state: &ServerState, revision: Id) -> Result<Arc<Publication>> {
    let current = state.lock()?;
    let publication = current.as_ref().ok_or_else(stopped_preview)?;
    if publication.revision != revision {
        return Err(RekallError::conflict(
            "A newer mockup revision is available.",
        ));
    }
    Ok(publication.clone())
}

fn validate_comment(revision: Id, comment: &PreviewComment) -> Result<()> {
    format_preview_comment(comment)?;
    let element = &comment.element;
    let page = element.page_url.split(['?', '#']).next();
    if page != Some(document_path(revision).as_str()) {
        return Err(RekallError::illegal(
            "Selected element must belong to this mockup revision.",
        ));
    }
    let valid_tag = !element.tag.is_empty()
        && element.tag.len() <= 128
        && element
            .tag
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b':'));
    let valid_bounds = element
        .rect
        .as_ref()
        .is_none_or(|rect| rect.width >= 0.0 && rect.height >= 0.0);
    if !valid_tag || element.selector.len() > 2_048 || !valid_bounds {
        return Err(RekallError::illegal("Selected element context is invalid."));
    }
    Ok(())
}

fn stopped_preview() -> RekallError {
    RekallError::conflict("The mockup is no longer published.")
}

fn server_io_failure(error: std::io::Error) -> RekallError {
    tracing::error!(%error, "mockup listener could not start");
    RekallError::internal(InternalFailure::Io, "Could not start the mockup listener.")
}

fn request_error(error: RekallError) -> Response {
    let status = match error {
        RekallError::IllegalArgument(_) => StatusCode::BAD_REQUEST,
        RekallError::NotFound(_) | RekallError::UnknownAnchor(_) => StatusCode::NOT_FOUND,
        RekallError::Conflict(_)
        | RekallError::Integrity(_)
        | RekallError::AmbiguousAnchor { .. } => StatusCode::CONFLICT,
        RekallError::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
    };
    error_response(status, error.message())
}

fn error_response(status: StatusCode, message: impl Into<String>) -> Response {
    (
        status,
        Json(ErrorBody {
            message: message.into(),
        }),
    )
        .into_response()
}

#[cfg(test)]
#[path = "../../tests/unit/preview/mockup_server_tests.rs"]
mod tests;
