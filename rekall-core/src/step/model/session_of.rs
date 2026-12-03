use rekall_kernel::Id;
use rekall_store::task_step;

/// The run of steps from the opener of the session `member_id` belongs to up to the next opener.
pub(crate) fn session_of(checklist: &[task_step::Model], member_id: Id) -> &[task_step::Model] {
    let member_index = checklist.iter().position(|step| step.id == member_id).unwrap_or(0);
    let opening = checklist[..=member_index].iter().rposition(task_step::Model::opens_session).unwrap_or(0);
    let closing = checklist[member_index + 1..].iter().position(task_step::Model::opens_session).map_or(checklist.len(), |gap| member_index + 1 + gap);
    &checklist[opening..closing]
}
