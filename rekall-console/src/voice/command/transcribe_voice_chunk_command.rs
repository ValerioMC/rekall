use rekall_kernel::Id;

#[derive(Clone, Debug)]
pub struct TranscribeVoiceChunkCommand {
    pub session_id: Id,
    pub wav_bytes: Vec<u8>,
}
