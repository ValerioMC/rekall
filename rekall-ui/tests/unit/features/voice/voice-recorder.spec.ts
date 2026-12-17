import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createBrowserVoiceRecorder } from '@/features/voice/lib/voice-recorder'

let processor: { onaudioprocess: ((event: unknown) => void) | null }

class FakeAudioContext {
  readonly sampleRate = 16_000
  readonly state = 'running'
  readonly destination = {}
  createMediaStreamSource = () => ({ connect: vi.fn(), disconnect: vi.fn() })
  createGain = () => ({ gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() })
  createScriptProcessor = () => (processor = { onaudioprocess: null, connect: vi.fn(), disconnect: vi.fn() } as never)
  close = async () => undefined
}

function play(amplitude: number, seconds: number): void {
  const samples = new Float32Array(16_000 * seconds).fill(amplitude)
  processor.onaudioprocess!({ inputBuffer: { getChannelData: () => samples } })
}

describe('createBrowserVoiceRecorder', () => {
  beforeEach(() => {
    vi.stubGlobal('AudioContext', FakeAudioContext)
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: async () => ({ getTracks: () => [] }) }
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends a complete phrase after half a second of silence', async () => {
    const onChunk = vi.fn<(wav: ArrayBuffer) => void>()
    const recorder = createBrowserVoiceRecorder({ onChunk, onLevel: vi.fn() })
    await recorder.start()

    play(0.25, 0.4)
    play(0, 0.2)
    play(0.5, 0.4)
    play(0, 0.499)
    expect(onChunk).not.toHaveBeenCalled()

    play(0, 0.001)
    expect(onChunk).toHaveBeenCalledTimes(1)
    const [wav] = onChunk.mock.calls[0]!
    const samples = new Int16Array(wav, 44)
    expect(samples).toEqual(Int16Array.from([
      ...new Int16Array(6_400).fill(8_192),
      ...new Int16Array(3_200),
      ...new Int16Array(6_400).fill(16_384),
      ...new Int16Array(8_000)
    ]))
    expect(recorder.stop()).toBeNull()
  })

  it('sends only segments that hold speech, however long the silence', async () => {
    const onChunk = vi.fn()
    const recorder = createBrowserVoiceRecorder({ onChunk, onLevel: vi.fn() })
    await recorder.start()

    for (let second = 0; second < 90; second += 1) play(0, 1)
    expect(onChunk).not.toHaveBeenCalled()

    play(0.5, 4)
    expect(onChunk).toHaveBeenCalledTimes(1)
    play(0, 1)
    expect(recorder.stop()).toBeNull()
  })
})
