use std::sync::LazyLock;

use regex::Regex;
use rekall_kernel::{RekallError, Result};

const LOOPBACK_NAMES: [&str; 4] = ["localhost", "127.0.0.1", "::1", "[::1]"];
static IPV4_LOOPBACK: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^127(\.\d{1,3}){3}$").expect("a valid pattern"));

/// Validates a preview target URL: must be `http://` or `https://` on a loopback host.
pub fn validate_target_url(raw: &str) -> Result<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(RekallError::illegal("Preview URL is required."));
    }
    if trimmed.chars().any(|c| c.is_whitespace() || c.is_control()) {
        return Err(RekallError::illegal("Preview URL cannot contain whitespace or control characters."));
    }
    let Some((scheme, rest)) = trimmed.split_once("://") else {
        return Err(RekallError::illegal("Preview URL must start with http:// or https://."));
    };
    let scheme_lower = scheme.to_ascii_lowercase();
    if scheme_lower != "http" && scheme_lower != "https" {
        return Err(RekallError::illegal("Preview URL must use http:// or https://."));
    }
    let (authority, tail) = match rest.find(['/', '?', '#']) {
        Some(idx) => (&rest[..idx], &rest[idx..]),
        None => (rest, ""),
    };
    if authority.is_empty() || authority.contains('@') {
        return Err(RekallError::illegal("Preview URL must name a loopback host without credentials."));
    }
    let (host, port) = split_host_port(authority)?;
    if !is_loopback_host(&host) {
        return Err(RekallError::illegal(format!("Preview URL host '{host}' must be a loopback address (localhost, 127.0.0.1, or [::1]).")));
    }
    if let Some(port) = port {
        if port.parse::<u16>().ok().filter(|p| *p > 0).is_none() {
            return Err(RekallError::illegal(format!("Preview URL has an invalid port '{port}'.")));
        }
    }
    let normalized_tail = if tail == "/" { "" } else { tail };
    Ok(format!("{scheme_lower}://{authority}{normalized_tail}"))
}

fn split_host_port(authority: &str) -> Result<(String, Option<&str>)> {
    if authority.starts_with('[') {
        let Some(close) = authority.find(']') else {
            return Err(RekallError::illegal("Preview URL has an unclosed IPv6 host bracket."));
        };
        let host = authority[..=close].to_string();
        let after = &authority[close + 1..];
        if after.is_empty() {
            return Ok((host, None));
        }
        let Some(port) = after.strip_prefix(':') else {
            return Err(RekallError::illegal("Preview URL has an invalid host authority."));
        };
        return Ok((host, Some(port)));
    }
    match authority.split_once(':') {
        Some((host, port)) if !host.is_empty() => Ok((host.to_string(), Some(port))),
        Some(_) => Err(RekallError::illegal("Preview URL is missing its host.")),
        None => Ok((authority.to_string(), None)),
    }
}

fn is_loopback_host(host: &str) -> bool {
    let lower = host.to_ascii_lowercase();
    LOOPBACK_NAMES.contains(&lower.as_str()) || IPV4_LOOPBACK.is_match(&lower)
}

#[cfg(test)]
#[path = "../../../tests/unit/preview/rule/preview_url_rule_tests.rs"]
mod tests;
