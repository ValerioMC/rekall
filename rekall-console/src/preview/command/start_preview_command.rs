/// Command to start or retarget a task's loopback live preview proxy.
#[derive(Clone, Debug)]
pub struct StartPreviewCommand {
    pub target_url: String,
}
