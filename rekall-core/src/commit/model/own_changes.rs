use std::path::PathBuf;

use crate::commit::PendingChange;

pub(in crate::commit) struct OwnChanges {
    pub root: PathBuf,
    pub changes: Vec<PendingChange>,
}
