use rekall_kernel::RekallError;

use super::*;

#[test]
fn accepts_loopback_http_and_https_urls_and_strips_bare_trailing_slash() {
    assert_eq!(validate_target_url("http://localhost:5173/").unwrap(), "http://localhost:5173");
    assert_eq!(validate_target_url("  http://127.0.0.1:3000/dashboard?tab=1  ").unwrap(), "http://127.0.0.1:3000/dashboard?tab=1");
    assert_eq!(validate_target_url("https://[::1]:4321").unwrap(), "https://[::1]:4321");
    assert_eq!(validate_target_url("http://127.0.0.2:8080").unwrap(), "http://127.0.0.2:8080");
}

#[test]
fn refuses_non_loopback_hosts_and_invalid_schemes() {
    for bad in [
        "",
        "   ",
        "localhost:5173",
        "file:///etc/passwd",
        "https://example.com",
        "http://192.168.1.5:3000",
        "http://user:pass@localhost:5173",
        "http://localhost:0",
        "http://localhost:abc",
        "http://localhost:5173/bad path",
    ] {
        let err = validate_target_url(bad).unwrap_err();
        assert!(matches!(err, RekallError::IllegalArgument(_)), "expected 400 for {bad:?}, got {err:?}");
    }
}
