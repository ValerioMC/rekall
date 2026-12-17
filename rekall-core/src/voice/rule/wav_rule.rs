use rekall_kernel::{RekallError, Result};

use crate::voice::model::VoiceAudioChunk;

pub const MAX_VOICE_CHUNK_BYTES: usize = 2 * 1024 * 1024;
pub const MAX_VOICE_CHUNK_DURATION_MS: u32 = 15_000;
pub const MAX_VOICE_SESSION_DURATION_MS: u32 = 60_000;
pub const VOICE_SAMPLE_RATE: u32 = 16_000;
pub const VOICE_CHANNELS: u16 = 1;
pub const VOICE_BITS_PER_SAMPLE: u16 = 16;

/// Validates that `bytes` is a non-empty RIFF/WAVE PCM 16-bit mono 16 kHz audio segment
/// within the per-chunk size and duration limits.
pub fn validate_wav_chunk(bytes: Vec<u8>) -> Result<VoiceAudioChunk> {
    if bytes.is_empty() {
        return Err(RekallError::illegal("Audio segment is empty."));
    }
    if bytes.len() > MAX_VOICE_CHUNK_BYTES {
        return Err(RekallError::illegal("Audio segment exceeds the 2 MiB limit."));
    }
    let (format, data_bytes) = parse_riff_wave(&bytes)?;
    if format.audio_format != 1 {
        return Err(RekallError::illegal("Audio segment must be uncompressed PCM (WAVE format 1)."));
    }
    if format.channels != VOICE_CHANNELS {
        return Err(RekallError::illegal("Audio segment must be mono (1 channel)."));
    }
    if format.sample_rate != VOICE_SAMPLE_RATE {
        return Err(RekallError::illegal("Audio segment must use a 16 kHz sample rate."));
    }
    if format.bits_per_sample != VOICE_BITS_PER_SAMPLE {
        return Err(RekallError::illegal("Audio segment must be 16-bit PCM."));
    }
    if data_bytes == 0 {
        return Err(RekallError::illegal("Audio segment contains no PCM samples."));
    }
    let bytes_per_sample = usize::from(format.channels) * usize::from(format.bits_per_sample / 8);
    if !data_bytes.is_multiple_of(bytes_per_sample) {
        return Err(RekallError::illegal("Audio segment PCM data is misaligned."));
    }
    let total_samples = (data_bytes / bytes_per_sample) as u64;
    let duration_ms = ((total_samples * 1000) / u64::from(format.sample_rate)).max(1);
    if duration_ms > u64::from(MAX_VOICE_CHUNK_DURATION_MS) {
        return Err(RekallError::illegal("Audio segment exceeds the 15-second limit."));
    }
    Ok(VoiceAudioChunk { wav_bytes: bytes, duration_ms: duration_ms as u32 })
}

struct WavFormat {
    audio_format: u16,
    channels: u16,
    sample_rate: u32,
    bits_per_sample: u16,
}

fn parse_riff_wave(bytes: &[u8]) -> Result<(WavFormat, usize)> {
    if bytes.len() < 44 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
        return Err(RekallError::illegal("Audio segment is not a valid RIFF/WAVE file."));
    }
    let mut cursor = 12usize;
    let mut format: Option<WavFormat> = None;
    let mut data_len: Option<usize> = None;
    while cursor + 8 <= bytes.len() {
        let id = &bytes[cursor..cursor + 4];
        let size = u32::from_le_bytes([bytes[cursor + 4], bytes[cursor + 5], bytes[cursor + 6], bytes[cursor + 7]]) as usize;
        let payload_start = cursor + 8;
        let payload_end = payload_start.checked_add(size).ok_or_else(|| RekallError::illegal("Audio segment has a corrupt chunk size."))?;
        if payload_end > bytes.len() {
            return Err(RekallError::illegal("Audio segment is truncated."));
        }
        if id == b"fmt " {
            if size < 16 {
                return Err(RekallError::illegal("Audio segment has an incomplete WAVE format header."));
            }
            let fmt = &bytes[payload_start..payload_start + 16];
            format = Some(WavFormat {
                audio_format: u16::from_le_bytes([fmt[0], fmt[1]]),
                channels: u16::from_le_bytes([fmt[2], fmt[3]]),
                sample_rate: u32::from_le_bytes([fmt[4], fmt[5], fmt[6], fmt[7]]),
                bits_per_sample: u16::from_le_bytes([fmt[14], fmt[15]]),
            });
        } else if id == b"data" {
            data_len = Some(size);
        }
        // RIFF chunks are word-aligned (padded to even byte count).
        cursor = payload_end + (size % 2);
    }
    let format = format.ok_or_else(|| RekallError::illegal("Audio segment is missing its WAVE format header."))?;
    let data_len = data_len.ok_or_else(|| RekallError::illegal("Audio segment is missing its WAVE data chunk."))?;
    Ok((format, data_len))
}
