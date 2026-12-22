//! What every outbound HTTP client of this crate shares: a client that goes through a connection's
//! proxy, and a failure told with its cause.

use std::time::Duration;

use reqwest::{Client, ClientBuilder};

/// A client for a site reached through the connection's proxy when it names one.
pub(crate) fn client_through(proxy_url: Option<&str>, timeout: Duration) -> Result<Client, String> {
    builder_through(proxy_url, timeout)?.build().map_err(|failure| failure_chain(&failure))
}

pub(crate) fn builder_through(proxy_url: Option<&str>, timeout: Duration) -> Result<ClientBuilder, String> {
    let builder = Client::builder().timeout(timeout);
    match proxy_url {
        Some(proxy) => Ok(builder.proxy(reqwest::Proxy::all(proxy).map_err(|_| "the connection's proxy is not a usable proxy address".to_string())?)),
        None => Ok(builder),
    }
}

/// reqwest's own message says only that sending failed; the cause (a timeout, a refused connection, a
/// certificate) is in its sources.
pub(crate) fn failure_chain(failure: &reqwest::Error) -> String {
    let mut reason = failure.to_string();
    let mut source = std::error::Error::source(failure);
    while let Some(cause) = source {
        reason.push_str(": ");
        reason.push_str(&cause.to_string());
        source = cause.source();
    }
    reason
}
