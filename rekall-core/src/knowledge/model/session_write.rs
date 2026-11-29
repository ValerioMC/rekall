use crate::knowledge::WaitingWrite;

/// What a session's direct write came to: the record as written, or the change now waiting for a
/// person on a project that reviews what sessions write.
#[derive(Debug)]
pub enum SessionWrite<T> {
    Written(T),
    Waiting(Box<WaitingWrite>),
}
