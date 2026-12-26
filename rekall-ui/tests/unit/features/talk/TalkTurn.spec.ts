import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { ChatEvent } from '@/features/chat/model/chat-event'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import TalkPanel from '@/features/talk/components/TalkPanel.vue'
import { useTalkStore } from '@/features/talk/store/talk.store'
import { saveAutoSend, saveReadAloud } from '@/features/voice/lib/voice-storage'
import { useConsoleStore } from '@/stores/console.store'
import { installStorage } from '../../support/memoryStorage'
import { CHAT_ID, FakeEventSource, MarkdownStub, chatSession } from '../chat/support'
import { installSpeech, installVoice } from '../voice/support'
import { ON_TASK, talkTask } from './support'

const sendMessage = vi.hoisted(() => vi.fn<(id: string, text: string) => Promise<void>>())

vi.mock('@/features/chat/api/chat.api', async (importOriginal) => ({ ...(await importOriginal<object>()), sendMessage }))

const Blank = { template: '<div />' }
const NO_TOKENS = { inputTokens: 0, cacheCreationInputTokens: 0, cacheReadInputTokens: 0, outputTokens: 0 }

describe('a whole turn of a talk', () => {
  let voice: ReturnType<typeof installVoice>
  let speech: ReturnType<typeof installSpeech>
  let panel: VueWrapper
  let stream: FakeEventSource

  beforeEach(async () => {
    installStorage()
    saveAutoSend(true)
    saveReadAloud(true)
    voice = installVoice()
    speech = installSpeech()
    vi.stubGlobal('EventSource', FakeEventSource)
    FakeEventSource.instances = []
    sendMessage.mockReset().mockResolvedValue(undefined)
    const pinia = createPinia()
    setActivePinia(pinia)
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:page*', name: 'review', component: Blank }] })
    await router.push('/review')
    vi.useFakeTimers()

    const session = chatSession({ mode: 'DISCUSS' })
    useConsoleStore().tasks = [talkTask()]
    useTerminalStore().upsert(session)
    useTalkStore().open(ON_TASK)
    panel = mount(TalkPanel, {
      attachTo: document.body,
      props: { subject: ON_TASK, session },
      global: { plugins: [pinia, router], stubs: { AppMarkdownEditor: MarkdownStub } }
    })
    stream = FakeEventSource.instances[0]!
    stream.open()
    stream.finishReplay()
    voice.emit({ kind: 'listening' })
    await wait(1_000)
  })

  afterEach(() => {
    panel.unmount()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    delete window.rekallDesktop
  })

  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  const isFilling = () => panel.find('[data-testid=talk-send-fill]').exists()
  const sent = () => sendMessage.mock.calls

  async function hear(event: ChatEvent): Promise<void> {
    stream.emit(event)
    await wait(0)
  }

  async function finishSentence(): Promise<void> {
    speech.emit({ kind: 'finished' })
    await wait(0)
  }

  async function startSaying(words: string): Promise<void> {
    voice.emit({ kind: 'speaking' })
    voice.emit({ kind: 'provisional', text: words })
    await wait(700)
  }

  async function finishSaying(words: string): Promise<void> {
    voice.emit({ kind: 'final', text: words })
    voice.emit({ kind: 'quiet' })
    await wait(0)
  }

  function played(): string[] {
    const rests = voice.restVoice.mock
    const spoken = speech.speak.mock
    return [
      ...rests.calls.map(([resting], index) => ({ order: rests.invocationCallOrder[index]!, what: resting ? '(rest)' : '(listen)' })),
      ...spoken.calls.map(([{ text }], index) => ({ order: spoken.invocationCallOrder[index]!, what: text }))
    ]
      .sort((before, after) => before.order - after.order)
      .map(({ what }) => what)
  }

  it('goes from the words of the person to the answer read aloud, and back to the person', async () => {
    const question = '[Talk]\nAloud: English\n\nAt: Review\nAddress: /review\nSaid: Is step 2 ready?'
    await startSaying('is step two')
    expect(panel.get('[data-testid=talk-provisional]').text()).toBe('is step two')
    await finishSaying('Is step 2 ready?')
    expect(isFilling()).toBe(false)

    await wait(250)
    expect(isFilling()).toBe(true)
    await wait(1_499)
    expect(sent()).toEqual([])
    await wait(1)
    expect(sent()).toEqual([[CHAT_ID, question]])

    await hear({ seq: 1, type: 'userMessage', text: question })
    await hear({ seq: 2, type: 'assistantText', messageId: 'm', text: 'Yes, it is ready. It waits', complete: false, parentToolUseId: null })
    await finishSentence()
    expect(played()).toEqual(['(rest)', 'Yes, it is ready.'])

    await hear({ seq: 3, type: 'assistantText', messageId: 'm', text: 'Yes, it is ready. It waits for your review.', complete: true, parentToolUseId: null })
    await hear({ seq: 4, type: 'turnFinished', usage: NO_TOKENS, durationMs: 900, outcome: 'completed', costUsd: null, context: null })
    await finishSentence()
    await wait(300)
    expect(played()).toEqual(['(rest)', 'Yes, it is ready.', 'It waits for your review.', '(listen)'])

    await startSaying('then start step')
    await finishSaying('Then start step 3.')
    await wait(1_750)
    expect(sent().slice(1)).toEqual([[CHAT_ID, '[Talk]\nAloud: English\n\nAt: Review\nAddress: /review\nSaid: Then start step 3.']])
  })
})
