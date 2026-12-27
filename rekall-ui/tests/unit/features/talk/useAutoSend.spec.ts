import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { effectScope, ref, type EffectScope } from 'vue'
import { useAutoSend, type AutoSend } from '@/features/talk/composables/useAutoSend'
import { useHeard } from '@/features/talk/composables/useHeard'
import type { MicrophoneState } from '@/features/talk/composables/useTalkMicrophone'
import { saveAutoSend, saveSendingPause } from '@/features/voice/lib/voice-storage'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import { installStorage } from '../../support/memoryStorage'
import { installVoice } from '../voice/support'
import type { ProjectId } from '@/model/branded'

const PROJECT = 'p-1' as ProjectId

describe('sending by itself after the pause', () => {
  let voice: ReturnType<typeof installVoice>
  let scope: EffectScope
  const microphone = ref<MicrophoneState>('listening')
  const draft = ref('')
  const takesMessages = ref(true)
  const isPointing = ref(false)
  const send = vi.fn<() => Promise<boolean>>()

  beforeEach(async () => {
    vi.useFakeTimers()
    installStorage()
    setActivePinia(createPinia())
    saveAutoSend(true)
    voice = installVoice()
    microphone.value = 'listening'
    draft.value = ''
    takesMessages.value = true
    isPointing.value = false
    send.mockReset().mockImplementation(async () => {
      draft.value = ''
      return true
    })
    scope = effectScope()
    await useDictationStore().start(null, { name: 'Talk', write: (words) => (draft.value = `${draft.value} ${words}`.trim()) })
    voice.emit({ kind: 'listening' })
  })

  afterEach(() => {
    scope.stop()
    voice.emit({ kind: 'finished' })
    delete window.rekallDesktop
    vi.useRealTimers()
  })

  function open(): AutoSend {
    const dictation = useDictationStore()
    return scope.run(() => {
      const { heard } = useHeard(() => dictation.provisional)
      return useAutoSend({
        projectId: () => PROJECT,
        microphone: () => microphone.value,
        heard: () => heard.value,
        dottedWords: () => dictation.provisional,
        hasSettledWords: () => draft.value !== '',
        takesMessages: () => takesMessages.value,
        isPointing: () => isPointing.value,
        send
      })
    })!
  }

  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

  async function say(words: string): Promise<void> {
    voice.emit({ kind: 'speaking' })
    await wait(600)
    voice.emit({ kind: 'provisional', text: words })
    await wait(400)
  }

  async function stop(): Promise<void> {
    voice.emit({ kind: 'quiet' })
    await wait(0)
  }

  async function settle(words: string): Promise<void> {
    voice.emit({ kind: 'final', text: words })
    await wait(0)
  }

  it('sends once, when the pause that was chosen is over', async () => {
    saveSendingPause('3')
    const turn = open()
    await say('add a summary')
    expect(turn.phase.value).toBe('speaking')
    await stop()
    await settle('Add a summary.')

    await wait(249)
    expect(turn.phase.value).toBe('speaking')
    await wait(1)
    expect(turn.phase.value).toBe('pausing')
    await wait(2_499)
    expect(send).not.toHaveBeenCalled()
    await wait(1)
    expect(send).toHaveBeenCalledOnce()
    await wait(60_000)
    expect(send).toHaveBeenCalledOnce()
    expect(turn.phase.value).toBe('empty')
  })

  it('is stopped by a sound at the last moment, and counts again from its end', async () => {
    const turn = open()
    await say('add a summary')
    await stop()
    await settle('Add a summary.')
    await wait(1_740)
    await say('at the top')
    await settle('At the top.')
    expect(send).not.toHaveBeenCalled()

    await stop()
    await wait(1_749)
    expect(turn.phase.value).toBe('pausing')
    expect(send).not.toHaveBeenCalled()
    await wait(1)
    expect(send).toHaveBeenCalledOnce()
  })

  it('waits for the words that are still dotted when the pause is over', async () => {
    saveSendingPause('1')
    const turn = open()
    await say('add a summary')
    await stop()
    await wait(5_000)
    expect(turn.phase.value).toBe('settling')
    expect(send).not.toHaveBeenCalled()

    await settle('Add a summary.')
    expect(send).toHaveBeenCalledOnce()
  })

  it('waits the pause its project sets in place of the application one', async () => {
    saveSendingPause('5')
    saveSendingPause('1', PROJECT)
    open()

    await say('add a summary')
    await settle('Add a summary.')
    await stop()
    await wait(750)

    expect(send).toHaveBeenCalledOnce()
  })

  it('sends nothing by itself in a project that turns it off', async () => {
    saveAutoSend(false, PROJECT)
    const turn = open()

    await say('add a summary')
    await settle('Add a summary.')
    await stop()
    await wait(10_000)

    expect(turn.phase.value).toBeNull()
    expect(send).not.toHaveBeenCalled()
  })

  it('holds a message that could not be sent, and never tries again by itself', async () => {
    send.mockResolvedValue(false)
    const turn = open()
    await say('add a summary')
    await stop()
    await settle('Add a summary.')
    await wait(60_000)

    expect(send).toHaveBeenCalledOnce()
    expect(turn.phase.value).toBe('held')
  })

  it('is held by Wait until something more is said', async () => {
    const turn = open()
    await say('add a summary')
    await stop()
    await wait(600)
    turn.hold()
    await settle('Add a summary.')
    voice.emit({ kind: 'speaking' })
    await stop()
    await wait(60_000)
    expect(turn.phase.value).toBe('held')
    expect(send).not.toHaveBeenCalled()

    await say('at the top')
    expect(turn.phase.value).toBe('speaking')
    await stop()
    await settle('At the top.')
    await wait(1_750)
    expect(send).toHaveBeenCalledOnce()
  })

  it('never sends a draft it found on opening, or one written before the option was turned on', async () => {
    draft.value = 'Yesterday.'
    const turn = open()
    await wait(60_000)
    expect(turn.phase.value).toBe('held')

    saveAutoSend(false)
    await wait(0)
    expect(turn.phase.value).toBeNull()
    saveAutoSend(true)
    await wait(60_000)

    expect(turn.phase.value).toBe('held')
    expect(send).not.toHaveBeenCalled()
  })

  it('holds what was said when the microphone goes off, also once it is on again', async () => {
    const turn = open()
    await say('add a summary')
    await stop()
    microphone.value = 'finishing'
    await settle('Add a summary.')
    await wait(60_000)
    expect(turn.phase.value).toBe('held')

    microphone.value = 'listening'
    await wait(60_000)
    expect(turn.phase.value).toBe('held')
    expect(send).not.toHaveBeenCalled()
  })

  it('holds while the person points, and after the pick', async () => {
    const turn = open()
    await say('make this')
    isPointing.value = true
    await stop()
    await settle('Make this.')
    await wait(60_000)
    expect(turn.phase.value).toBe('held')

    isPointing.value = false
    await wait(60_000)
    expect(turn.phase.value).toBe('held')
    expect(send).not.toHaveBeenCalled()
  })

  it('is postponed by an approval or a rest of the microphone, then waits the whole pause again', async () => {
    const turn = open()
    await say('add a summary')
    await settle('Add a summary.')
    await stop()
    await wait(1_700)
    takesMessages.value = false
    await wait(60_000)
    expect(turn.phase.value).toBe('postponed')

    takesMessages.value = true
    await wait(1_999)
    await useDictationStore().rest(true)
    await wait(60_000)
    expect(send).not.toHaveBeenCalled()

    await useDictationStore().rest(false)
    await wait(1_999)
    expect(send).not.toHaveBeenCalled()
    await wait(1)
    expect(send).toHaveBeenCalledOnce()
  })

  it('is not held for ever by a noise, steady or in bursts', async () => {
    open()
    await say('add a summary')
    await settle('Add a summary.')
    await wait(4_599)
    expect(send).not.toHaveBeenCalled()
    await wait(1)
    expect(send).toHaveBeenCalledOnce()

    await stop()
    await say('and a title')
    await settle('And a title.')
    await stop()
    for (let burst = 0; burst < 10; burst += 1) {
      await wait(500)
      voice.emit({ kind: 'speaking' })
      await wait(300)
      voice.emit({ kind: 'quiet' })
    }
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('sends at once with Send, or as soon as the last words have settled', async () => {
    const turn = open()
    draft.value = 'Typed.'
    turn.hold()
    turn.sendNow()
    expect(send).toHaveBeenCalledOnce()
    await wait(0)

    await say('add a summary')
    turn.sendNow()
    await wait(0)
    expect(turn.phase.value).toBe('settling')
    await wait(900)
    turn.sendNow()
    expect(send).toHaveBeenCalledOnce()
    await settle('Add a summary.')
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('waits for the last words a second and a half, then sends what has settled', async () => {
    const turn = open()
    await say('add a summary')
    await settle('Add a summary.')
    await say('at the')
    turn.sendNow()
    await wait(1_499)
    expect(send).not.toHaveBeenCalled()
    await wait(1)
    expect(send).toHaveBeenCalledOnce()
  })

  it('keeps one fill for the whole pause, and it stays full while the message leaves', async () => {
    let accept: (sent: boolean) => void = () => {}
    send.mockImplementation(() => new Promise<boolean>((resolve) => (accept = resolve)))
    const turn = open()
    await say('add a')
    await stop()
    await wait(300)
    const fill = turn.fill.value
    expect(fill && fill.endsAt - fill.startedAt).toBe(1_500)

    voice.emit({ kind: 'provisional', text: 'add a summary' })
    await wait(100)
    expect(turn.fill.value).toBe(fill)
    await settle('Add a summary.')
    await wait(1_350)
    expect(send).toHaveBeenCalledOnce()
    expect(turn.fill.value).toBe(fill)

    draft.value = ''
    accept(true)
    await wait(0)
    expect(turn.fill.value).toBeNull()
  })

  it('has no turn with the option off or without a microphone, and Send still sends', async () => {
    saveAutoSend(false)
    const turn = open()
    await say('add a summary')
    await settle('Add a summary.')
    await stop()
    await wait(60_000)
    expect(turn.phase.value).toBeNull()
    expect(send).not.toHaveBeenCalled()

    await say('and more')
    turn.sendNow()
    expect(send).toHaveBeenCalledOnce()

    saveAutoSend(true)
    microphone.value = 'none'
    await wait(0)
    expect(turn.phase.value).toBeNull()
  })
})
