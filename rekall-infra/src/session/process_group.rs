use std::time::Duration;

#[cfg(unix)]
use tracing::warn;

pub(crate) async fn stop_session_group(pid: Option<u32>, grace: Duration) -> bool {
    #[cfg(unix)]
    if let Some(pid) = pid {
        return stop_unix_group(pid as libc::pid_t, grace).await;
    }
    #[cfg(not(unix))]
    drop((pid, grace));
    true
}

#[cfg(unix)]
async fn stop_unix_group(pid: libc::pid_t, grace: Duration) -> bool {
    if unsafe { libc::kill(-pid, libc::SIGKILL) } != 0 {
        let failure = std::io::Error::last_os_error();
        if failure.raw_os_error() == Some(libc::ESRCH) {
            return true;
        }
        warn!(%failure, pid, "Could not terminate the session process group");
        return false;
    }
    tokio::time::timeout(grace, wait_for_group(pid))
        .await
        .is_ok_and(|gone| gone)
}

#[cfg(unix)]
async fn wait_for_group(pid: libc::pid_t) -> bool {
    loop {
        if unsafe { libc::kill(-pid, 0) } != 0 {
            let failure = std::io::Error::last_os_error();
            if failure.raw_os_error() == Some(libc::ESRCH) {
                return true;
            }
            warn!(%failure, pid, "Could not verify the session process group stopped");
            return false;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}
