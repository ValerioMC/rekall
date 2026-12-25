use std::io::Write;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use portable_pty::{ChildKiller, MasterPty, PtySize};
use rekall_kernel::{Id, Instant};
use rekall_core::claude::{SessionProvider, TerminalLaunch, TerminalMode};
use tokio::sync::watch;
use tracing::debug;

use rekall_core::claude::{SessionKind, TerminalConnectionView, TerminalListener as Listener, TerminalView};
use super::scrollback::Scrollback;

pub(super) struct Terminal {
    pub(super) id: Id,
    pub(super) launch: TerminalLaunch,
    /// Opened to work, or typed a work line since: its end releases the task's running steps.
    pub(super) given_work: AtomicBool,
    /// The last size the pane asked for, as (columns, rows). Its lock also serialises every
    /// resize, so the kick's delayed restore cannot undo a resize that landed meanwhile.
    pub(super) size: Mutex<(u16, u16)>,
    pub(super) mode: TerminalMode,
    pub(super) provider: SessionProvider,
    pub(super) skip_permissions: bool,
    pub(super) model: Option<String>,
    pub(super) effort: Option<String>,
    pub(super) started_at: Instant,
    pub(super) last_activity_at: Mutex<Instant>,
    pub(super) closing: AtomicBool,
    pub(super) reaped: AtomicBool,
    pub(super) master: Mutex<Box<dyn MasterPty + Send>>,
    pub(super) writer: Mutex<Box<dyn Write + Send>>,
    pub(super) killer: Mutex<Box<dyn ChildKiller + Send + Sync>>,
    pub(super) pid: Option<u32>,
    pub(super) exit: watch::Receiver<Option<i32>>,
    pub(super) listeners: Mutex<Vec<(u64, Arc<dyn Listener>)>>,
    pub(super) scrollback: Mutex<Scrollback>,
}

impl Terminal {
    pub(super) fn alive(&self) -> bool {
        self.exit.borrow().is_none()
    }

    pub(super) fn view(&self) -> TerminalView {
        TerminalView {
            id: self.id,
            project_id: self.launch.project_id,
            task_id: self.launch.task_id,
            anchors: self.launch.anchors.clone(),
            working_dir: self.launch.working_dir.clone(),
            project_label: self.launch.project_label.clone(),
            task_code: self.launch.task_code.clone(),
            task_title: self.launch.task_title.clone(),
            mode: self.mode.clone(),
            works_steps: self.given_work.load(Ordering::SeqCst),
            discussion: self.mode.page_discussion(),
            principle: self.mode.principle_seed(),
            provider: self.provider,
            skip_permissions: self.skip_permissions,
            model: self.model.clone(),
            effort: self.effort.clone(),
            kind: SessionKind::Terminal,
            live: self.alive() && !self.closing.load(Ordering::SeqCst),
            awaiting_permission: false,
            chat_state: None,
            started_at: self.started_at,
            last_activity_at: *self.last_activity_at.lock().expect("never poisoned"),
            connections: self.launch.connections.iter().map(TerminalConnectionView::of).collect(),
        }
    }

    /// Asks the process to end, with SIGTERM.
    pub(super) fn destroy(&self) {
        #[cfg(unix)]
        if let Some(pid) = self.pid {
            unsafe {
                libc::kill(pid as i32, libc::SIGTERM);
            }
            return;
        }
        self.kill_through_handle();
    }

    /// Ends the process outright, with SIGKILL.
    pub(super) fn destroy_forcibly(&self) {
        #[cfg(unix)]
        if let Some(pid) = self.pid {
            unsafe {
                libc::kill(pid as i32, libc::SIGKILL);
            }
            return;
        }
        self.kill_through_handle();
    }

    /// Where there is no pid to signal, the PTY's own killer is the only way to end the child.
    fn kill_through_handle(&self) {
        if let Err(failed) = self.killer.lock().expect("never poisoned").kill() {
            debug!(%failed, terminal_id = %self.id, "Kill found the terminal's process already gone");
        }
    }

    pub(super) async fn wait_for(&self, timeout: Duration) -> bool {
        let mut exit = self.exit.clone();
        let exited = tokio::time::timeout(timeout, exit.wait_for(Option::is_some)).await.is_ok_and(|waited| waited.is_ok());
        exited
    }

    pub(super) async fn stop_for_handoff(&self, grace: Duration) -> bool {
        #[cfg(unix)]
        let foreground = self.master.lock().expect("never poisoned").process_group_leader().and_then(|group| {
            let leader = self.pid? as libc::pid_t;
            (group > 0 && group != leader && unsafe { libc::getsid(group) } == leader).then_some(group as u32)
        });
        self.destroy();
        if !self.wait_for(grace).await {
            self.destroy_forcibly();
        }
        let group_stopped = crate::session::process_group::stop_session_group(self.pid, grace).await;
        #[cfg(unix)]
        if !crate::session::process_group::stop_session_group(foreground, grace).await {
            return false;
        }
        group_stopped && self.wait_for(grace).await && self.reaped.load(Ordering::Acquire)
    }

    /// The exit code, or -1 while it is still running.
    pub(super) fn safe_exit_value(&self) -> i32 {
        self.exit.borrow().unwrap_or(-1)
    }

    pub(super) fn apply_win_size(&self, columns: u16, rows: u16) -> bool {
        let size = PtySize { rows, cols: columns, pixel_width: 0, pixel_height: 0 };
        match self.master.lock().expect("never poisoned").resize(size) {
            Ok(()) => true,
            Err(failed) => {
                debug!(%failed, terminal_id = %self.id, columns, rows, "Terminal resize failed");
                false
            }
        }
    }

    pub(super) fn notify_ended(&self, exit_code: i32, detail: &str) {
        let listeners = std::mem::take(&mut *self.listeners.lock().expect("never poisoned"));
        for (_, listener) in listeners {
            listener.ended(exit_code, detail);
        }
    }
}
