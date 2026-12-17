export const VOICE_SAMPLE_RATE = 16_000

/** Downsamples mono float32 PCM (-1..1) to 16 kHz signed 16-bit PCM. */
export function downsamplePcm(
  samples: Float32Array,
  inputSampleRate: number,
  targetSampleRate = VOICE_SAMPLE_RATE
): Int16Array {
  if (samples.length === 0) return new Int16Array(0)
  if (inputSampleRate <= targetSampleRate) {
    const out = new Int16Array(samples.length)
    for (let i = 0; i < samples.length; i += 1) {
      const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0))
      out[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff)
    }
    return out
  }

  const ratio = inputSampleRate / targetSampleRate
  const outLength = Math.floor(samples.length / ratio)
  const out = new Int16Array(outLength)
  let offset = 0
  for (let i = 0; i < outLength; i += 1) {
    const nextOffset = Math.min(samples.length, Math.round((i + 1) * ratio))
    let sum = 0
    let count = 0
    for (let j = offset; j < nextOffset; j += 1) {
      sum += samples[j] ?? 0
      count += 1
    }
    const avg = count > 0 ? sum / count : 0
    const clamped = Math.max(-1, Math.min(1, avg))
    out[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff)
    offset = nextOffset
  }
  return out
}

/** Encodes signed 16-bit mono PCM samples into a RIFF/WAVE container. */
export function encodeWav16kMono(samples: Int16Array, sampleRate = VOICE_SAMPLE_RATE): ArrayBuffer {
  const dataBytes = samples.length * 2
  const buffer = new ArrayBuffer(44 + dataBytes)
  const view = new DataView(buffer)

  writeAscii(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataBytes, true)
  writeAscii(view, 8, 'WAVE')
  writeAscii(view, 12, 'fmt ')
  view.setUint32(16, 16, true) // PCM header size
  view.setUint16(20, 1, true) // AudioFormat: PCM
  view.setUint16(22, 1, true) // NumChannels: mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true) // ByteRate: SampleRate * NumChannels * BitsPerSample/8
  view.setUint16(32, 2, true) // BlockAlign: NumChannels * BitsPerSample/8
  view.setUint16(34, 16, true) // BitsPerSample
  writeAscii(view, 36, 'data')
  view.setUint32(40, dataBytes, true)

  let offset = 44
  for (let i = 0; i < samples.length; i += 1) {
    view.setInt16(offset, samples[i] ?? 0, true)
    offset += 2
  }
  return buffer
}

export function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0
  let sumSquares = 0
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i] ?? 0
    sumSquares += sample * sample
  }
  return Math.sqrt(sumSquares / samples.length)
}

export function concatInt16Arrays(chunks: readonly Int16Array[]): Int16Array {
  let total = 0
  for (const chunk of chunks) total += chunk.length
  const merged = new Int16Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.length
  }
  return merged
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i))
  }
}
