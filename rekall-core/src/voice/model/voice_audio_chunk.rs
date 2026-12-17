/// Validated RIFF/WAVE PCM 16-bit mono 16 kHz audio segment.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct VoiceAudioChunk {
    pub wav_bytes: Vec<u8>,
    pub duration_ms: u32,
}
