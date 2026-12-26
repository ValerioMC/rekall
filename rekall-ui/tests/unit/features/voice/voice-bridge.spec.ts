import { describe, expect, it, vi } from 'vitest'
import type { VoiceEvent, VoiceHost } from '@/features/voice/model/voice'
import { loadBridge } from './native-bridge'

describe('the native dictation channel', () => {
  it('delivers late final messages before releasing the listener', async () => {
    const { desktop, invoke, unregisterCallback, deliver } = loadBridge<Required<VoiceHost>, VoiceEvent>('voice_bridge.js')
    const observed = vi.fn()
    await desktop.startVoice('it-IT', observed)
    expect(invoke).toHaveBeenCalledWith('start_voice', { language: 'it-IT', channel: '__CHANNEL__:7' })

    deliver({ index: 2, end: true })
    deliver({ index: 1, message: { kind: 'finished' } })
    expect(observed).not.toHaveBeenCalled()
    expect(unregisterCallback).not.toHaveBeenCalled()

    deliver({ index: 0, message: { kind: 'final', text: 'Ciao.' } })
    expect(observed.mock.calls).toEqual([[{ kind: 'final', text: 'Ciao.' }], [{ kind: 'finished' }]])
    expect(unregisterCallback).toHaveBeenCalledWith(7)
  })

  it('tells the desktop whether the microphone rests', async () => {
    const { desktop, invoke } = loadBridge<Required<VoiceHost>, VoiceEvent>('voice_bridge.js')
    await desktop.restVoice(true)
    await desktop.restVoice(false)
    expect(invoke.mock.calls).toEqual([['rest_voice', { resting: true }], ['rest_voice', { resting: false }]])
  })
})
