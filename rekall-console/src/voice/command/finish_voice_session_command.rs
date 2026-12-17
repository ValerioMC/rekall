use rekall_kernel::Id;

#[derive(Clone, Debug)]
pub struct FinishVoiceSessionCommand {
    pub session_id: Id,
    pub final_wav_bytes: Option<Vec<u8>>,
}
