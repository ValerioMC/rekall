import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import type { VoiceEvent } from '@/features/voice/model/voice'

const source = readFileSync(join(__dirname, '../../../../../rekall-app/desktop/src/voice/voice_bridge.js'), 'utf8')

type ChannelMessage =
  | { index: number; message: VoiceEvent }
  | { index: number; end: true }

function bridge() {
  const desktop = { startVoice: vi.fn<(language: string, onEvent: (event: VoiceEvent) => void) => Promise<void>>() }
  let callback: ((message: ChannelMessage) => void) | undefined
  const invoke = vi.fn(async () => {})
  const unregisterCallback = vi.fn()
  runInNewContext(source, {
    window: {
      rekallDesktop: desktop,
      __TAURI_INTERNALS__: {
        invoke,
        unregisterCallback,
        transformCallback: (listener: (message: ChannelMessage) => void) => {
          callback = listener
          return 7
        }
      }
    }
  })
  return {
    desktop,
    invoke,
    unregisterCallback,
    deliver(message: ChannelMessage) {
      if (!callback) throw new Error('The bridge did not register a callback')
      callback(message)
    }
  }
}

describe('the native dictation channel', () => {
  it('delivers late final messages before releasing the listener', async () => {
    const { desktop, invoke, unregisterCallback, deliver } = bridge()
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
})
