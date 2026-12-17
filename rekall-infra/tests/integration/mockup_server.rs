use std::fs;
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use rekall_core::claude::SessionKind;
use rekall_core::preview::{PreviewComment, PreviewCommentOutcome};
use rekall_infra::preview::{
    MockupApprovalOutcome, MockupBridge, MockupPaths, MockupServer, MockupSessionStatus,
    MockupSnapshot,
};
use rekall_kernel::{Id, RekallError, Result};
use reqwest::{header, Client, Response, StatusCode};
use serde::Deserialize;
use serde_json::json;
use tempfile::TempDir;

struct ReviewBridge {
    task_code: &'static str,
    live: Mutex<bool>,
    received: Mutex<Vec<PreviewComment>>,
}

#[async_trait]
impl MockupBridge for ReviewBridge {
    fn status(&self) -> MockupSessionStatus {
        MockupSessionStatus {
            task_code: self.task_code.to_owned(),
            has_live_session: *self.live.lock().unwrap(),
            comments_sent: self.received.lock().unwrap().len() as u64,
        }
    }

    fn submit_comment(&self, _revision: Id, comment: PreviewComment) -> Result<PreviewCommentOutcome> {
        if !*self.live.lock().unwrap() {
            return Err(RekallError::conflict("No session is open"));
        }
        let mut received = self.received.lock().unwrap();
        received.push(comment);
        Ok(PreviewCommentOutcome {
            session_id: Id::random(),
            session_kind: SessionKind::Chat,
            comments_sent: received.len() as u64,
        })
    }

    async fn approve(&self, revision: Id, _snapshot: MockupSnapshot) -> Result<MockupApprovalOutcome> {
        Ok(MockupApprovalOutcome {
            task_code: self.task_code.to_owned(),
            revision,
            approved_path: "/tmp/approved".into(),
            comments_sent: self.received.lock().unwrap().len() as u64,
        })
    }
}

struct Review {
    _data: TempDir,
    files: MockupPaths,
    bridge: Arc<ReviewBridge>,
    server: MockupServer,
}

impl Review {
    async fn start(task_code: &'static str, color: &str) -> Self {
        let data = tempfile::tempdir().unwrap();
        let files = MockupPaths::prepare(data.path(), Id::random(), Id::random()).unwrap();
        fs::create_dir(files.draft().join("styles")).unwrap();
        let bridge = Arc::new(ReviewBridge {
            task_code,
            live: Mutex::new(true),
            received: Mutex::new(Vec::new()),
        });
        Self::write(&files, color);
        let server = MockupServer::start(files.load().unwrap(), bridge.clone())
            .await
            .unwrap();
        Self {
            _data: data,
            files,
            bridge,
            server,
        }
    }

    fn write(files: &MockupPaths, color: &str) {
        fs::write(
            files.draft().join("index.html"),
            format!(
                r##"<!doctype html><html><head><link rel="stylesheet" href="styles/theme%20base.css">
<meta http-equiv="refresh" content="0;url=https://example.com">
<link rel="preconnect" href="https://example.com">
</head><body><a href="https://example.com">External</a><a href="#save">Focus</a>
<button id="save">{color}</button></body></html>"##
            ),
        ).unwrap();
        fs::write(
            files.draft().join("styles/theme base.css"),
            format!("button {{ color: {color} }}"),
        )
        .unwrap();
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct BrowserStatus {
    revision: Id,
    task_code: String,
    comments_sent: u64,
    has_live_session: bool,
}

fn client() -> Client {
    Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .unwrap()
}

async fn get_status(client: &Client, url: &str) -> BrowserStatus {
    let response = client
        .get(format!("{url}/__rekall_preview/status"))
        .send()
        .await
        .unwrap();
    assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
    response.error_for_status().unwrap().json().await.unwrap()
}

async fn open_stable(client: &Client, url: &str) -> String {
    let response = client.get(url).send().await.unwrap();
    assert_eq!(response.status(), StatusCode::TEMPORARY_REDIRECT);
    assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
    response.headers()[header::LOCATION]
        .to_str()
        .unwrap()
        .to_owned()
}

fn comment_payload(revision: Id, page_url: &str) -> serde_json::Value {
    json!({
        "revision": revision,
        "comment": "Reduce the width",
        "element": { "selector": "#save", "tag": "button", "pageUrl": page_url }
    })
}

async fn send_comment(
    client: &Client,
    url: &str,
    origin: &str,
    payload: serde_json::Value,
) -> Response {
    client
        .post(format!("{url}/__rekall_preview/comments"))
        .header(header::ORIGIN, origin)
        .json(&payload)
        .send()
        .await
        .unwrap()
}

#[tokio::test]
async fn serves_an_isolated_document_and_its_revision_assets() {
    let review = Review::start("RV-1", "red").await;
    let client = client();
    let url = review.server.browser_url();
    let page = open_stable(&client, url).await;
    let response = client.get(format!("{url}{page}")).send().await.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let headers = response.headers().clone();
    assert_eq!(headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(headers[header::X_CONTENT_TYPE_OPTIONS], "nosniff");
    assert_eq!(headers[header::CONTENT_TYPE], "text/html; charset=utf-8");
    let policy = headers[header::CONTENT_SECURITY_POLICY].to_str().unwrap();
    let nonce = policy
        .split_once("script-src 'nonce-")
        .unwrap()
        .1
        .split('\'')
        .next()
        .unwrap();
    assert!(policy.contains("default-src 'none'") && policy.contains("connect-src 'self'"));
    let html = response.text().await.unwrap();
    assert!(html.contains(&format!(r#"nonce="{nonce}""#)));
    assert!(html.contains("overlay.js"));
    assert!(html.contains(r##"href="#save""##));
    assert!(!html.contains("example.com"));
    assert!(html.contains(">red</button>"));

    let second_response = client.get(format!("{url}{page}")).send().await.unwrap();
    assert_ne!(
        second_response.headers()[header::CONTENT_SECURITY_POLICY],
        headers[header::CONTENT_SECURITY_POLICY]
    );
    let directory = page.strip_suffix("index.html").unwrap();
    let css = client
        .get(format!("{url}{directory}styles/theme%20base.css"))
        .send()
        .await
        .unwrap();
    assert_eq!(
        css.headers()[header::CONTENT_TYPE],
        "text/css; charset=utf-8"
    );
    assert_eq!(css.text().await.unwrap(), "button { color: red }");
    let missing = client
        .get(format!("{url}{directory}secret.css"))
        .send()
        .await
        .unwrap();
    assert_eq!(missing.status(), StatusCode::NOT_FOUND);
    let overlay = client
        .get(format!("{url}/__rekall_preview/overlay.js"))
        .send()
        .await
        .unwrap();
    assert_eq!(overlay.status(), StatusCode::OK);
    assert_eq!(overlay.headers()[header::CACHE_CONTROL], "no-store");
    assert!(overlay.text().await.unwrap().contains("Select element"));
}

#[tokio::test]
async fn publishes_on_the_same_listener_and_preserves_task_isolation() {
    let review = Review::start("RV-1", "red").await;
    let other = Review::start("RV-2", "green").await;
    let client = client();
    let url = review.server.browser_url();
    let other_url = other.server.browser_url();
    assert_ne!(url, other_url);

    let old_page = open_stable(&client, url).await;
    let old_revision = get_status(&client, url).await.revision;
    fs::remove_file(review.files.draft().join("index.html")).unwrap();
    assert!(review.files.load().is_err());
    assert_eq!(open_stable(&client, url).await, old_page);
    fs::write(
        review.files.draft().join("index.html"),
        "<p>Draft</p><script>alert(1)</script>",
    )
    .unwrap();
    let refused = review
        .server
        .publish(review.files.load().unwrap())
        .unwrap_err();
    assert!(refused.is_illegal_argument());
    assert_eq!(get_status(&client, url).await.revision, old_revision);
    assert_eq!(open_stable(&client, url).await, old_page);
    Review::write(&review.files, "blue");
    let current = review.server.publish(review.files.load().unwrap()).unwrap();
    assert_ne!(current, old_revision);
    assert_eq!(get_status(&client, url).await.revision, current);

    let page = open_stable(&client, url).await;
    let old_directory = old_page.strip_suffix("index.html").unwrap();
    let stale = client
        .get(format!("{url}{old_directory}styles/theme%20base.css"))
        .send()
        .await
        .unwrap();
    assert_eq!(stale.status(), StatusCode::NOT_FOUND);
    let isolated = client
        .get(format!("{other_url}{page}"))
        .send()
        .await
        .unwrap();
    assert_eq!(isolated.status(), StatusCode::NOT_FOUND);
    let current_css = page.replace("index.html", "styles/theme%20base.css");
    let css = client
        .get(format!("{url}{current_css}"))
        .send()
        .await
        .unwrap()
        .text()
        .await
        .unwrap();
    assert_eq!(css, "button { color: blue }");
    assert_ne!(get_status(&client, other_url).await.revision, current);

    let url = url.to_owned();
    review.server.shutdown().await;
    assert!(client.get(url).send().await.is_err());
}

#[tokio::test]
async fn accepts_only_current_same_origin_comments_with_valid_element_context() {
    let review = Review::start("RV-1", "red").await;
    let client = client();
    let url = review.server.browser_url();
    let page = open_stable(&client, url).await;
    let status = get_status(&client, url).await;
    assert_eq!(status.task_code, "RV-1");
    assert!(status.has_live_session);

    let foreign_host = client
        .get(url)
        .header(header::HOST, "example.com")
        .send()
        .await
        .unwrap();
    assert_eq!(foreign_host.status(), StatusCode::FORBIDDEN);
    let payload = comment_payload(status.revision, &page);
    let foreign_origin = send_comment(&client, url, "https://example.com", payload.clone()).await;
    assert_eq!(foreign_origin.status(), StatusCode::FORBIDDEN);
    let mut invalid = payload.clone();
    invalid["element"]["selector"] = json!(" ");
    assert_eq!(
        send_comment(&client, url, url, invalid).await.status(),
        StatusCode::BAD_REQUEST
    );
    let invalid_page = comment_payload(status.revision, "/somewhere-else");
    assert_eq!(
        send_comment(&client, url, url, invalid_page).await.status(),
        StatusCode::BAD_REQUEST
    );
    let mut oversized = payload.clone();
    oversized["comment"] = json!("x".repeat(33 * 1024));
    assert_eq!(
        send_comment(&client, url, url, oversized).await.status(),
        StatusCode::BAD_REQUEST
    );

    let accepted = send_comment(&client, url, url, payload.clone()).await;
    assert_eq!(accepted.status(), StatusCode::OK);
    let outcome = accepted.json::<PreviewCommentOutcome>().await.unwrap();
    assert_eq!(outcome.comments_sent, 1);
    assert_eq!(
        review.bridge.received.lock().unwrap()[0].element.selector,
        "#save"
    );

    Review::write(&review.files, "blue");
    let revision = review.server.publish(review.files.load().unwrap()).unwrap();
    let expired = send_comment(&client, url, url, payload).await;
    assert_eq!(expired.status(), StatusCode::CONFLICT);
    assert_eq!(get_status(&client, url).await.comments_sent, 1);

    *review.bridge.live.lock().unwrap() = false;
    let current = open_stable(&client, url).await;
    let inactive = send_comment(&client, url, url, comment_payload(revision, &current)).await;
    assert_eq!(inactive.status(), StatusCode::CONFLICT);
    assert_eq!(review.bridge.received.lock().unwrap().len(), 1);
}
