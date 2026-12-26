import { describe, expect, it, vi } from 'vitest'
import { loadBridge } from './native-bridge'

type SpeechEvent =
  | { readonly kind: 'started' | 'finished' | 'silenced' }
  | { readonly kind: 'failed'; readonly text: string }

interface Utterance {
  readonly text: string
  readonly language: string
  readonly voiceId?: string
  readonly speed: string
}

interface SpeechHost {
  speechVoices(language: string): Promise<unknown>
  speak(utterance: Utterance, onEvent: (event: SpeechEvent) => void): Promise<void>
  silence(): Promise<void>
  openVoiceSettings(): Promise<void>
}

const SENTENCE: Utterance = { text: 'Lo sconto viene prima.', language: 'it-IT', voiceId: 'alice', speed: '1.2' }

function speechBridge() {
  return loadBridge<SpeechHost, SpeechEvent>('speech_bridge.js')
}

describe('the native voice', () => {
  it('tells what happens to a sentence in order, then releases the listener', async () => {
    const { desktop, invoke, unregisterCallback, deliver } = speechBridge()
    const observed = vi.fn()
    await desktop.speak(SENTENCE, observed)
    expect(invoke).toHaveBeenCalledWith('speak', { utterance: SENTENCE, channel: '__CHANNEL__:7' })

    deliver({ index: 1, message: { kind: 'finished' } })
    expect(observed).not.toHaveBeenCalled()

    deliver({ index: 0, message: { kind: 'started' } })
    expect(observed.mock.calls).toEqual([[{ kind: 'started' }], [{ kind: 'finished' }]])
    expect(unregisterCallback).not.toHaveBeenCalled()

    deliver({ index: 2, end: true })
    expect(unregisterCallback).toHaveBeenCalledWith(7)
  })

  it('releases the listener of a sentence that is refused, and says why', async () => {
    const { desktop, invoke, unregisterCallback } = speechBridge()
    invoke.mockRejectedValueOnce('unknown variant `3`')

    await expect(desktop.speak({ ...SENTENCE, speed: '3' }, vi.fn())).rejects.toThrow('unknown variant `3`')
    expect(unregisterCallback).toHaveBeenCalledWith(7)
  })

  it('lists the voices of one language', async () => {
    const { desktop, invoke } = speechBridge()
    const alice = { id: 'alice', name: 'Alice', quality: 'basic' }
    invoke.mockResolvedValueOnce([alice])

    await expect(desktop.speechVoices('it-IT')).resolves.toEqual([alice])
    expect(invoke).toHaveBeenCalledWith('speech_voices', { language: 'it-IT' })
  })

  it('leaves the choice of what to open to the application', async () => {
    const { desktop, invoke } = speechBridge()

    await desktop.silence()
    await desktop.openVoiceSettings()

    expect(invoke.mock.calls.map(([command, args]) => [command, args])).toEqual([
      ['silence', undefined],
      ['open_voice_settings', undefined]
    ])
  })
})
