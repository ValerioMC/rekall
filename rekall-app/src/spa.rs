//! The console: `rekall-ui/dist` served as static files built into the binary, and the
//! client-side routes answered with `index.html`, so a refresh on one gets the application rather
//! than a 404. A path nothing answers is a 404, whatever the method.

use std::path::{Component, Path, PathBuf};
use std::sync::Arc;

use axum::body::Body;
use axum::extract::{Request, State};
use axum::http::{header, HeaderValue, Method, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use rekall_http::shared::error::framework;
use rekall_http::shared::IMMUTABLE_CACHE_CONTROL;
use rust_embed::RustEmbed;

#[derive(RustEmbed)]
#[folder = "../rekall-ui/dist"]
#[allow_missing = true]
struct Bundle;

/// Where the files come from: the bundle built in, or a folder named by `rekall.ui.dist`.
#[derive(Clone)]
pub struct Assets {
    folder: Option<Arc<PathBuf>>,
}

impl Assets {
    pub fn new(folder: Option<PathBuf>) -> Self {
        Self { folder: folder.map(Arc::new) }
    }

    fn read(&self, relative: &str) -> Option<Vec<u8>> {
        if relative.is_empty() || relative.ends_with('/') {
            return None;
        }
        match &self.folder {
            Some(folder) => {
                let safe = Path::new(relative);
                if safe.components().any(|c| !matches!(c, Component::Normal(_))) {
                    return None;
                }
                let file = folder.join(safe);
                file.is_file().then(|| std::fs::read(file).ok()).flatten()
            }
            None => Bundle::get(relative).map(|file| file.data.into_owned()),
        }
    }
}

/// The paths of `rekall-ui/src/router/index.ts`, plus the ones older links may still name.
const CLIENT_ROUTES: &[&str] = &[
    "/", "/work", "/work/board", "/task/{*rest}", "/review", "/review/{*rest}", "/console", "/projects", "/projects/", "/projects/{*rest}", "/companies",
    "/companies/", "/companies/{*rest}", "/summary/{*rest}", "/connections", "/connections/", "/connections/{*rest}", "/tasks", "/tasks/", "/tasks/{*rest}", "/search",
    "/calendar", "/report", "/provider-report", "/diagrams", "/exports", "/security", "/claude", "/principles", "/principles/{*rest}", "/settings", "/settings/{*rest}",
];

pub fn routes(assets: Assets) -> Router {
    let mut router = Router::new();
    for path in CLIENT_ROUTES {
        router = router.route(path, get(index));
    }
    router.fallback(resource).with_state(assets)
}

/// `index.html` for a client-side route, with its charset named.
async fn index(State(assets): State<Assets>) -> Response {
    match serve(&assets, "index.html") {
        Some(mut response) => {
            response.headers_mut().insert(header::CONTENT_TYPE, HeaderValue::from_static("text/html;charset=UTF-8"));
            response
        }
        None => framework(StatusCode::NOT_FOUND),
    }
}

/// Whatever no route answers: a static file for a GET or HEAD, and a 404 for anything else, since
/// the path names no resource rather than a resource with other methods.
async fn resource(State(assets): State<Assets>, request: Request) -> Response {
    if request.method() != Method::GET && request.method() != Method::HEAD {
        return framework(StatusCode::NOT_FOUND);
    }
    let path = request.uri().path();
    let Ok(decoded) = percent_decode(path.trim_start_matches('/')) else {
        return framework(StatusCode::NOT_FOUND);
    };
    serve(&assets, &decoded).unwrap_or_else(|| framework(StatusCode::NOT_FOUND))
}

fn serve(assets: &Assets, relative: &str) -> Option<Response> {
    let bytes = assets.read(relative)?;
    let mime = mime_guess::from_path(relative).first_or_octet_stream();
    let mut response = Body::from(bytes).into_response();
    if let Ok(value) = HeaderValue::from_str(mime.as_ref()) {
        response.headers_mut().insert(header::CONTENT_TYPE, value);
    }
    let cache_control = if relative.starts_with("assets/") { IMMUTABLE_CACHE_CONTROL } else { "no-cache" };
    response.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static(cache_control));
    response.headers_mut().insert(header::ACCEPT_RANGES, HeaderValue::from_static("bytes"));
    Some(response)
}

fn percent_decode(text: &str) -> Result<String, ()> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = std::str::from_utf8(bytes.get(i + 1..i + 3).ok_or(())?).map_err(|_| ())?;
            out.push(u8::from_str_radix(hex, 16).map_err(|_| ())?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| ())
}

#[cfg(test)]
#[path = "../tests/unit/spa_tests.rs"]
mod tests;
