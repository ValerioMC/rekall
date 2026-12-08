use axum::http::{header, HeaderValue, StatusCode};
use axum::response::{IntoResponse, Response};
use serde::Serialize;

pub const IMMUTABLE_CACHE_CONTROL: &str = "public, max-age=31536000, immutable";

/// `201 Created` with the JSON body.
pub fn created<T: Serialize>(body: T) -> Response {
    (StatusCode::CREATED, axum::Json(body)).into_response()
}

/// `202 Accepted`, for work that goes on after the answer.
pub fn accepted() -> Response {
    StatusCode::ACCEPTED.into_response()
}

/// `204 No Content`.
pub fn no_content() -> Response {
    StatusCode::NO_CONTENT.into_response()
}

/// A rendered PNG; `versioned` means its URL names one image for good, so the browser keeps it.
pub fn png(bytes: Vec<u8>, versioned: bool) -> Response {
    let cache = if versioned { IMMUTABLE_CACHE_CONTROL } else { "no-cache" };
    ([(header::CONTENT_TYPE, HeaderValue::from_static("image/png")), (header::CACHE_CONTROL, HeaderValue::from_static(cache))], bytes).into_response()
}
