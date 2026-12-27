import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import TalkPanel from '@/features/talk/components/TalkPanel.vue'
import type { TalkSubject } from '@/features/talk/model/talk'
import { useTalkStore } from '@/features/talk/store/talk.store'
import { useChatStore } from '@/features/chat/store/chat.store'
import type { Terminal } from '@/features/claude/model/terminal'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useModalGate } from '@/composables/useModalGate'
import { isReadAloudOn, saveAutoSend, saveReadAloud, saveSendingPause, saveVoiceLanguage } from '@/features/voice/lib/voice-storage'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import { CHAT_ID, FakeEventSource, MarkdownStub, chatSession } from '../chat/support'
import { page } from '../knowledge/knowledge-fixtures'
import { installStorage } from '../../support/memoryStorage'
import { installSpeech, installVoice } from '../voice/support'
import { ON_KNOWLEDGE, ON_TASK, PROJECT, projectSession, talkProject, talkTask } from './support'
import type { Project } from '@/features/catalog/model/catalog'

const chatApi = vi.hoisted(() => ({ sendMessage: vi.fn(), interrupt: vi.fn(), answerPermission: vi.fn() }))
const closeTerminal = vi.hoisted(() => vi.fn())
const sectionsApi = vi.hoisted(() => ({ fetchProjectSections: vi.fn(), fetchSectionContexts: vi.fn(async () => []) }))

vi.mock('@/features/chat/api/chat.api', () => ({ ...chatApi, chatEventsUrl: () => '/events', parseChatEvent: () => null }))
vi.mock('@/features/project/api/project-sections.api', () => sectionsApi)
vi.mock('@/features/claude/api/terminal.api', () => ({
  fetchTerminals: vi.fn(async () => []),
  openTerminal: vi.fn(),
  closeTerminal,
  sendTerminalInput: vi.fn()
}))

const Blank = { template: '<div />' }

let pinia: Pinia
let router: Router
let panel: VueWrapper | null = null

async function openPanel(session: Terminal = chatSession({ mode: 'DISCUSS' }), subject: TalkSubject = ON_TASK): Promise<VueWrapper> {
  useTalkStore().open(subject)
  panel = mount(TalkPanel, {
    attachTo: document.body,
    props: { subject, session },
    global: { plugins: [pinia, router], stubs: { AppMarkdownEditor: MarkdownStub } }
  })
  await flushPromises()
  return panel
}

function draftWords(): string[] {
  return useTalkStore().draft.map(({ place, words }) => `${place.title}: ${words}`)
}

async function type(wrapper: VueWrapper, text: string): Promise<void> {
  const field = wrapper.get('[data-testid=talk-field]')
  await field.setValue(text)
  await field.trigger('keydown', { key: 'Enter' })
}

describe('the Talk panel', () => {
  beforeEach(async () => {
    installStorage()
    pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/review', name: 'review', component: Blank },
        { path: '/projects', name: 'projects', component: Blank },
        { path: '/projects/:id/:tab?/:view?/:record?/:sub?', name: 'project-detail', component: Blank },
        { path: '/settings/:section?/:topic?', name: 'settings', component: Blank }
      ]
    })
    await router.push('/review')
    useConsoleStore().tasks = [talkTask()]
    useTerminalStore().upsert(chatSession({ mode: 'DISCUSS' }))
    useChatStore().select(CHAT_ID)
    useChatStore().noteConnection({ connected: true, reconnecting: false })
  })

  afterEach(() => {
    panel?.unmount()
    panel = null
    vi.useRealTimers()
    delete window.rekallDesktop
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('files spoken words under the screen the person is on when they are confirmed', async () => {
    const voice = installVoice()
    const wrapper = await openPanel()
    voice.emit({ kind: 'listening' })
    voice.emit({ kind: 'final', text: 'The same summary here.' })
    await router.push('/projects')
    voice.emit({ kind: 'provisional', text: 'and this' })
    await flushPromises()
    expect(wrapper.findAll('[data-testid=talk-passage-place]').map((place) => place.text())).toEqual(['Review', 'Projects'])
    expect(wrapper.get('[data-testid=talk-provisional]').text()).toBe('and this')

    voice.emit({ kind: 'final', text: 'And this list.' })
    await flushPromises()

    expect(draftWords()).toEqual(['Review: The same summary here.', 'Projects: And this list.'])
  })

  it('sends the draft as one message, typed words included, and clears it', async () => {
    chatApi.sendMessage.mockResolvedValue(undefined)
    const wrapper = await openPanel()
    await type(wrapper, 'A summary.')
    await wrapper.get('[data-testid=talk-field]').setValue('Short.')

    await wrapper.get('[data-testid=talk-send]').trigger('click')
    await flushPromises()

    expect(chatApi.sendMessage).toHaveBeenCalledWith(CHAT_ID, '[Talk]\n\nAt: Review\nAddress: /review\nSaid: A summary. Short.')
    expect(draftWords()).toEqual([])
  })

  it('keeps the draft and says why when the send fails', async () => {
    chatApi.sendMessage.mockRejectedValue(new Error('The session has closed.'))
    const wrapper = await openPanel()
    await type(wrapper, 'A summary.')

    await wrapper.get('[data-testid=talk-send]').trigger('click')
    await flushPromises()

    expect(draftWords()).toEqual(['Review: A summary.'])
    expect(wrapper.get('[data-testid=talk-send-error]').text()).toContain('The session has closed.')
  })

  it('keeps the words confirmed while the message is on its way', async () => {
    let accept = (): void => {}
    chatApi.sendMessage.mockReturnValue(new Promise<void>((resolve) => (accept = resolve)))
    const voice = installVoice()
    const wrapper = await openPanel()
    voice.emit({ kind: 'listening' })
    voice.emit({ kind: 'final', text: 'First.' })
    await flushPromises()
    await wrapper.get('[data-testid=talk-send]').trigger('click')

    voice.emit({ kind: 'final', text: 'Second.' })
    accept()
    await flushPromises()

    expect(draftWords()).toEqual(['Review: Second.'])
  })

  it('sends from anywhere with its shortcut, never with an empty draft', async () => {
    chatApi.sendMessage.mockResolvedValue(undefined)
    await openPanel()
    const mac = /mac/i.test(navigator.platform)
    const press = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, metaKey: mac, ctrlKey: !mac, bubbles: true }))
    press()
    expect(chatApi.sendMessage).not.toHaveBeenCalled()

    useTalkStore().hear({ title: 'Review', context: null, anchor: null, address: '/review' }, 'Here.')
    press()
    await flushPromises()

    expect(chatApi.sendMessage).toHaveBeenCalledOnce()
  })

  it('takes the microphone from a field dictation once that one has finished', async () => {
    const voice = installVoice()
    const dictation = useDictationStore()
    void dictation.start()
    voice.emit({ kind: 'listening' })

    await openPanel()
    expect(voice.stopVoice).toHaveBeenCalledOnce()
    expect(voice.startVoice).toHaveBeenCalledOnce()
    voice.emit({ kind: 'finished' })
    await flushPromises()

    expect(voice.startVoice).toHaveBeenCalledTimes(2)
    expect(dictation.destinationName).toBe('Talk')
  })

  it('listens in the language of the project of its session, and names it on the key', async () => {
    const voice = installVoice()
    saveVoiceLanguage('it-IT', PROJECT)

    const wrapper = await openPanel()
    voice.emit({ kind: 'listening' })
    await flushPromises()

    expect(voice.startVoice).toHaveBeenCalledWith('it-IT', expect.any(Function))
    expect(wrapper.get('[data-testid=talk-language]').text()).toBe('IT')
  })

  it('keeps listening while folded, and closing stops the microphone but not the session', async () => {
    const voice = installVoice()
    const wrapper = await openPanel()
    voice.emit({ kind: 'listening' })
    await wrapper.get('[data-testid=talk-fold]').trigger('click')
    expect(voice.stopVoice).not.toHaveBeenCalled()

    wrapper.unmount()
    panel = null
    await flushPromises()

    expect(voice.stopVoice).toHaveBeenCalledOnce()
    expect(closeTerminal).not.toHaveBeenCalled()
  })

  it('has no microphone key without the native voice', async () => {
    const wrapper = await openPanel()

    expect(wrapper.find('[data-testid=talk-microphone]').exists()).toBe(false)
    expect(wrapper.get('[data-testid=talk-field]').attributes('placeholder')).toContain('Type')
  })

  it('shows an approval without taking the focus from the page', async () => {
    const field = document.body.appendChild(document.createElement('input'))
    const wrapper = await openPanel()
    field.focus()

    useChatStore().ingest(CHAT_ID, { seq: 1, type: 'permissionRequested', requestId: 'r', toolUseId: 'u', name: 'Bash', input: { tool: 'bash', command: 'ls', description: null } })
    await flushPromises()

    expect(wrapper.find('[data-testid=thread-approval]').exists()).toBe(true)
    expect(document.activeElement).toBe(field)
  })

  it('folds on Escape only when the focus is inside, and marks an answer that arrives folded', async () => {
    const wrapper = await openPanel()
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(useTalkStore().folded).toBe(false)

    await wrapper.get('[data-testid=talk-field]').trigger('keydown', { key: 'Escape' })
    expect(useTalkStore().folded).toBe(true)
    const chat = useChatStore()
    chat.ingest(CHAT_ID, { seq: 1, type: 'assistantText', messageId: 'm', text: 'I would shorten it.', complete: true, parentToolUseId: null })
    chat.ingest(CHAT_ID, { seq: 2, type: 'turnFinished', usage: chat.timelineOf(CHAT_ID).tokens, durationMs: 1, outcome: 'success', costUsd: null, context: null } as never)
    await flushPromises()

    expect(wrapper.get('[data-testid=talk-bar-news]').text()).toBe('1 answer')
  })

  it('offers to start again when the session ends, and keeps the draft', async () => {
    const wrapper = await openPanel()
    await type(wrapper, 'A summary.')

    await wrapper.setProps({ session: chatSession({ mode: 'DISCUSS', live: false }) })

    expect(wrapper.find('[data-testid=talk-restart]').exists()).toBe(true)
    expect(wrapper.get<HTMLButtonElement>('[data-testid=talk-send]').element.disabled).toBe(true)
    expect(draftWords()).toEqual(['Review: A summary.'])
  })

  it('edits a passage where it stands and removes one that is emptied', async () => {
    const wrapper = await openPanel()
    await type(wrapper, 'A summary.')
    const words = wrapper.get('[data-testid=talk-words]')
    expect(words.text()).toBe('A summary.')

    await words.trigger('focus')
    words.element.textContent = 'Another summary.'
    await words.trigger('input')
    expect(draftWords()).toEqual(['Review: Another summary.'])

    words.element.textContent = ''
    await words.trigger('input')
    await wrapper.get('[data-testid=talk-words]').trigger('blur')
    expect(draftWords()).toEqual([])
  })

  it('names the knowledge base and its project, open and folded', async () => {
    useConsoleStore().projects = [talkProject()]
    const wrapper = await openPanel(projectSession(), ON_KNOWLEDGE)

    expect(wrapper.get('[data-testid=talk-panel]').attributes('aria-label')).toBe('Talk about the knowledge base of Vega Platform')
    expect(wrapper.get('h2').text()).toBe('Knowledge base')
    expect(wrapper.get('[data-testid=talk-project]').text()).toBe('Vega Platform')
    expect(wrapper.get('[data-testid=talk-intro]').text()).toContain('such as VG-12')
    await wrapper.get('[data-testid=talk-fold]').trigger('click')

    expect(wrapper.get('[data-testid=talk-bar]').text()).toContain('Knowledge base')
  })

  it('shows a page by its own title, and sends its full name', async () => {
    chatApi.sendMessage.mockResolvedValue(undefined)
    useConsoleStore().projects = [talkProject({ companyName: 'Acme' })]
    sectionsApi.fetchProjectSections.mockResolvedValue([page('s-1', 'Voice dictation')])
    await useProjectSectionsStore().load(PROJECT)
    await router.push('/projects/p-1/knowledge/page/s-1')
    const wrapper = await openPanel(projectSession(), ON_KNOWLEDGE)
    await type(wrapper, 'None of this is true.')
    expect(wrapper.get('[data-testid=talk-now]').text()).toBe('Voice dictation')
    expect(wrapper.get('[data-testid=talk-passage-place]').text()).toBe('Voice dictation')

    await wrapper.get('[data-testid=talk-send]').trigger('click')
    await flushPromises()

    expect(chatApi.sendMessage).toHaveBeenCalledWith(CHAT_ID, expect.stringContaining('At: Vega Platform · Knowledge · Voice dictation (Acme)\nAnchor: project:vega'))
    expect(draftWords()).toEqual([])
  })

  describe('that sends by itself after a pause', () => {
    let voice: ReturnType<typeof installVoice>

    beforeEach(() => {
      vi.useFakeTimers()
      voice = installVoice()
      saveAutoSend(true)
      chatApi.sendMessage.mockResolvedValue(undefined)
    })

    afterEach(() => {
      delete document.documentElement.dataset.motion
    })

    const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
    const nextStep = (wrapper: VueWrapper) => wrapper.get('[data-testid=talk-turn]').text()
    const sendKey = (wrapper: VueWrapper) => wrapper.get<HTMLButtonElement>('[data-testid=talk-send]')
    const isFilling = (wrapper: VueWrapper) => wrapper.find('[data-testid=talk-send-fill]').exists()

    async function listen(): Promise<VueWrapper> {
      const wrapper = await openPanel()
      voice.emit({ kind: 'listening' })
      await wait(1_000)
      return wrapper
    }

    async function say(words: string): Promise<void> {
      voice.emit({ kind: 'speaking' })
      voice.emit({ kind: 'provisional', text: words })
      await wait(0)
    }

    async function sayAndStop(words: string): Promise<void> {
      await say(words)
      voice.emit({ kind: 'final', text: words })
      voice.emit({ kind: 'quiet' })
      await wait(0)
    }

    function askApproval(): void {
      useChatStore().ingest(CHAT_ID, { seq: 1, type: 'permissionRequested', requestId: 'r', toolUseId: 'u', name: 'Bash', input: { tool: 'bash', command: 'ls', description: null } })
    }

    it('says how long after the last word it sends, and Send waits in slate', async () => {
      saveSendingPause('1.5')
      const wrapper = await listen()
      expect(nextStep(wrapper)).toBe('Sends 1.5 s after you stop')
      expect(wrapper.get('[data-testid=talk-rule]').attributes('href')).toBe('/settings/talk')
      expect(sendKey(wrapper).element.disabled).toBe(true)

      await say('a summary')

      expect(nextStep(wrapper)).toBe('Sends 1.5 s after you stop')
      expect(sendKey(wrapper).element.disabled).toBe(false)
      expect(wrapper.find('.key-gold').exists()).toBe(false)
    })

    it('fills Send with gold during the pause, then sends once', async () => {
      const wrapper = await listen()
      await sayAndStop('A summary.')
      await wait(400)

      expect(nextStep(wrapper)).toContain('About to send')
      expect(wrapper.find('[data-testid=talk-wait]').exists()).toBe(true)
      expect(sendKey(wrapper).classes()).toContain('key-slate')
      expect(isFilling(wrapper)).toBe(true)
      await wait(60_000)

      expect(chatApi.sendMessage).toHaveBeenCalledOnce()
      expect(chatApi.sendMessage).toHaveBeenCalledWith(CHAT_ID, '[Talk]\n\nAt: Review\nAddress: /review\nSaid: A summary.')
      expect(draftWords()).toEqual([])
      expect(isFilling(wrapper)).toBe(false)
    })

    it('says in how many seconds it sends when motion is reduced', async () => {
      document.documentElement.dataset.motion = 'reduced'
      const wrapper = await listen()
      await sayAndStop('A summary.')
      await wait(400)

      expect(nextStep(wrapper)).toContain('Sends in 2 s')
    })

    it('waits for the person after Wait, with Send in gold', async () => {
      const wrapper = await listen()
      await sayAndStop('A summary.')
      await wait(400)
      await wrapper.get('[data-testid=talk-wait]').trigger('click')
      await wait(60_000)

      expect(chatApi.sendMessage).not.toHaveBeenCalled()
      expect(nextStep(wrapper)).toBe('Waiting for you')
      expect(sendKey(wrapper).classes()).toContain('key-gold')
      expect(isFilling(wrapper)).toBe(false)

      await sendKey(wrapper).trigger('click')
      await wait(0)
      expect(chatApi.sendMessage).toHaveBeenCalledOnce()
    })

    it.each<[string, (wrapper: VueWrapper) => Promise<unknown>]>([
      ['types', (wrapper) => wrapper.get('[data-testid=talk-field]').setValue('and')],
      ['touches what was said', (wrapper) => wrapper.get('[data-testid=talk-words]').trigger('focusin')],
      ['turns the microphone off', (wrapper) => wrapper.get('[data-testid=talk-microphone]').trigger('click')],
      ['points at something', (wrapper) => wrapper.get('[data-testid=talk-point]').trigger('click')]
    ])('holds the message when the person %s', async (_what, act) => {
      const wrapper = await listen()
      await sayAndStop('A summary.')
      await act(wrapper)
      await wait(60_000)

      expect(nextStep(wrapper)).toBe('Waiting for you')
      expect(chatApi.sendMessage).not.toHaveBeenCalled()
    })

    it('holds what is left when a passage is removed', async () => {
      const wrapper = await listen()
      await sayAndStop('A summary.')
      await router.push('/projects')
      await sayAndStop('And this list.')
      await wrapper.get('[data-testid=talk-passage-remove]').trigger('click')
      await wait(60_000)

      expect(draftWords()).toEqual(['Projects: And this list.'])
      expect(chatApi.sendMessage).not.toHaveBeenCalled()
    })

    it('asks for an answer to the approval first, then waits the whole pause again', async () => {
      const wrapper = await listen()
      askApproval()
      await sayAndStop('A summary.')
      await wait(60_000)

      expect(nextStep(wrapper)).toBe('Answer the request first')
      expect(sendKey(wrapper).element.disabled).toBe(true)
      expect(chatApi.sendMessage).not.toHaveBeenCalled()

      useChatStore().ingest(CHAT_ID, { seq: 2, type: 'permissionResolved', requestId: 'r', allowed: true })
      await wait(1_999)
      expect(chatApi.sendMessage).not.toHaveBeenCalled()
      await wait(1)
      expect(chatApi.sendMessage).toHaveBeenCalledOnce()
    })

    it('sends nothing behind an open dialog', async () => {
      const dialog = useModalGate()
      await listen()
      dialog.open()
      await sayAndStop('A summary.')
      await wait(60_000)
      expect(chatApi.sendMessage).not.toHaveBeenCalled()

      dialog.close()
      await wait(2_000)
      expect(chatApi.sendMessage).toHaveBeenCalledOnce()
    })

    it('keeps a message that could not be sent, says so in the folded bar, and does not try again', async () => {
      chatApi.sendMessage.mockRejectedValue(new Error('The session has closed.'))
      const wrapper = await listen()
      await wrapper.get('[data-testid=talk-fold]').trigger('click')
      await sayAndStop('A summary.')
      await wait(60_000)

      expect(chatApi.sendMessage).toHaveBeenCalledOnce()
      expect(draftWords()).toEqual(['Review: A summary.'])
      expect(wrapper.get('[data-testid=talk-bar-news]').text()).toBe('Not sent')
    })

    it('sends the last words too when Send is pressed while they are still dotted', async () => {
      const wrapper = await listen()
      await say('a summary')
      await sendKey(wrapper).trigger('click')
      expect(chatApi.sendMessage).not.toHaveBeenCalled()

      voice.emit({ kind: 'final', text: 'A summary.' })
      await wait(0)

      expect(chatApi.sendMessage).toHaveBeenCalledWith(CHAT_ID, expect.stringContaining('Said: A summary.'))
    })

    it('shows the pause and the work of the session in one place of the folded bar', async () => {
      const wrapper = await listen()
      await wrapper.get('[data-testid=talk-fold]').trigger('click')
      const signal = () => wrapper.get('[data-testid=talk-bar-signal]')
      expect(signal().find('.dictation-eq--live').exists()).toBe(true)

      await sayAndStop('A summary.')
      await wait(400)
      expect(signal().find('[data-testid=talk-bar-ring]').exists()).toBe(true)

      await wait(60_000)
      useChatStore().ingest(CHAT_ID, { seq: 1, type: 'userMessage', text: 'A summary.' })
      await wait(0)
      expect(signal().find('[data-testid=thread-live-dot]').exists()).toBe(true)
    })

    it('leads to the project’s own settings for what the project sets', async () => {
      saveSendingPause('3', PROJECT)
      const wrapper = await listen()
      const rule = () => wrapper.get('[data-testid=talk-rule]')

      expect(rule().text()).toBe('Sends 3 s after you stop')
      expect(rule().attributes('href')).toBe(`/projects/${PROJECT}/settings/talk`)
      expect(rule().attributes('title')).toContain('Pause set in')

      saveAutoSend(false, PROJECT)
      saveReadAloud(false, PROJECT)
      await wait(0)
      expect(wrapper.get('[data-testid=talk-intro-setup]').attributes('href')).toBe(`/projects/${PROJECT}/settings/talk`)
    })

    it('introduces the pause, and the settings when both options are off', async () => {
      const wrapper = await listen()
      const introduction = () => wrapper.get('[data-testid=talk-intro]').text()
      expect(introduction()).toContain('Stop for 2 s and they are sent.')

      saveAutoSend(false)
      await wait(0)
      expect(introduction()).toContain('Rekall can also send by itself when you stop, and read the answers to you.')
      expect(wrapper.get('[data-testid=talk-intro-setup]').attributes('href')).toBe('/settings/talk')

      saveReadAloud(true)
      await wait(0)
      expect(wrapper.find('[data-testid=talk-intro-setup]').exists()).toBe(false)
    })

    it('says nothing of it on a machine that cannot dictate', async () => {
      delete window.rekallDesktop
      const wrapper = await openPanel()

      expect(nextStep(wrapper)).toBe('')
      expect(wrapper.find('[data-testid=talk-intro-turn]').exists()).toBe(false)
      expect(sendKey(wrapper).classes()).toContain('key-gold')
    })

    it('waits for Send as before when the option is off', async () => {
      saveAutoSend(false)
      const wrapper = await listen()
      await sayAndStop('A summary.')
      await wait(60_000)

      expect(nextStep(wrapper)).toBe('')
      expect(isFilling(wrapper)).toBe(false)
      expect(sendKey(wrapper).classes()).toContain('key-gold')
      expect(chatApi.sendMessage).not.toHaveBeenCalled()

      await say('and more')
      await sendKey(wrapper).trigger('click')
      await wait(0)
      expect(chatApi.sendMessage).toHaveBeenCalledOnce()
    })
  })

  describe('that reads the answers aloud', () => {
    let voice: ReturnType<typeof installVoice>
    let speech: ReturnType<typeof installSpeech>
    let seq = 0

    beforeEach(() => {
      vi.useFakeTimers()
      seq = 0
      voice = installVoice()
      speech = installSpeech()
      saveReadAloud(true)
      saveAutoSend(true)
      chatApi.sendMessage.mockResolvedValue(undefined)
      useChatStore().noteReplayed(CHAT_ID)
    })

    const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
    const line = (wrapper: VueWrapper) => wrapper.get('[data-testid=talk-turn]').text()
    const microphone = (wrapper: VueWrapper) => wrapper.get('[data-testid=talk-microphone]')
    const isReading = (wrapper: VueWrapper) => wrapper.find('[data-testid=talk-cut-in]').exists()
    const spoken = () => speech.speak.mock.calls.map(([utterance]) => utterance.text)

    async function listen(): Promise<VueWrapper> {
      const wrapper = await openPanel()
      voice.emit({ kind: 'listening' })
      await wait(1_000)
      return wrapper
    }

    async function told(event: object): Promise<void> {
      useChatStore().ingest(CHAT_ID, { seq: (seq += 1), ...event } as never)
      await wait(0)
    }

    const answer = (text: string, messageId = 'm') => told({ type: 'assistantText', messageId, text, complete: true, parentToolUseId: null })
    const endTurn = (outcome = 'completed') => told({ type: 'turnFinished', usage: useChatStore().timelineOf(CHAT_ID).tokens, durationMs: 1, outcome, costUsd: null, context: null })

    const askApproval = () => told({ type: 'permissionRequested', requestId: 'r', toolUseId: 'u', name: 'Bash', input: { tool: 'bash', command: 'ls', description: null } })

    async function hearSentence(): Promise<void> {
      speech.emit({ kind: 'started' })
      speech.emit({ kind: 'finished' })
      await wait(0)
    }

    function pressShortcut(): void {
      const mac = /mac/i.test(navigator.platform)
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, metaKey: mac, ctrlKey: !mac, bubbles: true }))
    }

    it('says so, offers to cut in and pauses the microphone, then goes back to listening', async () => {
      const wrapper = await listen()
      const width = microphone(wrapper).classes().includes('mic-key')

      await answer('It runs. It is done.')

      expect(line(wrapper)).toBe('Reading aloud')
      expect(wrapper.get('[data-testid=talk-cut-in]').text()).toContain('Cut in')
      expect(wrapper.get('[data-testid=talk-cut-in]').classes()).toContain('key-slate')
      expect(wrapper.find('[data-testid=talk-send]').exists()).toBe(false)
      expect([microphone(wrapper).text(), microphone(wrapper).attributes('aria-pressed')]).toEqual(['Paused EN', 'true'])
      expect(microphone(wrapper).classes().includes('mic-key')).toBe(width)

      await hearSentence()
      await hearSentence()
      await wait(300)
      expect(isReading(wrapper)).toBe(false)
      expect(microphone(wrapper).text()).toBe('Listening EN')
      expect(line(wrapper)).toBe('Sends 2 s after you stop')
    })

    it.each<[string, (wrapper: VueWrapper) => unknown]>([
      ['its key', (wrapper) => wrapper.get('[data-testid=talk-cut-in]').trigger('click')],
      ['the shortcut', () => pressShortcut()]
    ])('is cut in with %s, and the microphone listens again', async (_with, act) => {
      const wrapper = await listen()
      await answer('It runs. It is done.')

      act(wrapper)
      await wait(300)

      expect(speech.silence).toHaveBeenCalledOnce()
      expect(isReading(wrapper)).toBe(false)
      expect(microphone(wrapper).text()).toBe('Listening EN')
      expect(spoken()).toEqual(['It runs.'])
      expect(chatApi.sendMessage).not.toHaveBeenCalled()
    })

    it('keeps the focus on the key that was Cut in and is Send again', async () => {
      const wrapper = await listen()
      await answer('It runs.')
      const key = wrapper.get<HTMLButtonElement>('[data-testid=talk-cut-in]').element
      key.focus()

      key.click()
      await wait(300)

      expect(wrapper.get('[data-testid=talk-send]').element).toBe(key)
    })

    it('stops the voice together with the answer', async () => {
      const wrapper = await listen()
      await told({ type: 'userMessage', text: 'Go on.' })
      await answer('It runs. It is done.')

      await wrapper.get('[data-testid=talk-stop]').trigger('click')

      expect(chatApi.interrupt).toHaveBeenCalledOnce()
      expect(speech.silence).toHaveBeenCalledOnce()
      expect(isReading(wrapper)).toBe(false)
    })

    it('waits for the pause and the message of a person who is speaking', async () => {
      await listen()
      voice.emit({ kind: 'speaking' })
      voice.emit({ kind: 'provisional', text: 'and this' })
      await answer('It runs.')
      voice.emit({ kind: 'final', text: 'And this.' })
      voice.emit({ kind: 'quiet' })
      await wait(1_700)
      expect(spoken()).toEqual([])

      await wait(300)
      expect(chatApi.sendMessage).toHaveBeenCalledOnce()
      expect(spoken()).toEqual(['It runs.'])
    })

    it('waits for the last words of the person also when messages leave by hand', async () => {
      saveAutoSend(false)
      await listen()
      voice.emit({ kind: 'speaking' })
      voice.emit({ kind: 'provisional', text: 'and this' })
      voice.emit({ kind: 'quiet' })
      await answer('It runs.')
      await wait(60_000)
      expect(spoken()).toEqual([])

      voice.emit({ kind: 'final', text: 'And this.' })
      await wait(0)
      expect(spoken()).toEqual(['It runs.'])
    })

    it('leaves a sound the time to become words before it reads', async () => {
      saveAutoSend(false)
      await listen()
      voice.emit({ kind: 'speaking' })
      await answer('It runs.')
      voice.emit({ kind: 'quiet' })
      await wait(749)
      expect(spoken()).toEqual([])

      await wait(1)
      expect(spoken()).toEqual(['It runs.'])
    })

    it('reads what is left of an answer when its turn ends halfway', async () => {
      await listen()
      await told({ type: 'userMessage', text: 'Go on.' })
      await told({ type: 'assistantText', messageId: 'm', text: 'It runs. It is do', complete: false, parentToolUseId: null })
      await hearSentence()
      expect(spoken()).toEqual(['It runs.'])

      await endTurn('failed')

      expect(spoken()).toEqual(['It runs.', 'It is do'])
    })

    it('reads while a message is held, and holds it still', async () => {
      const wrapper = await listen()
      voice.emit({ kind: 'speaking' })
      voice.emit({ kind: 'final', text: 'A summary.' })
      voice.emit({ kind: 'quiet' })
      await wait(600)
      await wrapper.get('[data-testid=talk-wait]').trigger('click')
      await wait(1_000)

      await answer('It runs.')
      expect(isReading(wrapper)).toBe(true)
      await hearSentence()
      await wait(60_000)

      expect(line(wrapper)).toBe('Waiting for you')
      expect(chatApi.sendMessage).not.toHaveBeenCalled()
    })

    it('turns the microphone off when its key is pressed during the pause', async () => {
      const wrapper = await listen()
      await answer('It runs. It is done.')

      await microphone(wrapper).trigger('click')
      voice.emit({ kind: 'finished' })
      await wait(0)

      expect(microphone(wrapper).text()).toBe('Listen')
      expect(isReading(wrapper)).toBe(true)
    })

    it('announces a request, then listens and asks to answer it first', async () => {
      const wrapper = await listen()
      await askApproval()
      expect(spoken()).toEqual(['A request is waiting for you.'])
      expect(line(wrapper)).toBe('Reading aloud')

      await hearSentence()
      await wait(300)

      expect(line(wrapper)).toBe('Answer the request first')
      expect(microphone(wrapper).text()).toBe('Listening EN')
      expect(wrapper.get<HTMLButtonElement>('[data-testid=talk-send]').element.disabled).toBe(true)
    })

    it('still sends by itself the message that waited for the request', async () => {
      await listen()
      voice.emit({ kind: 'speaking' })
      voice.emit({ kind: 'final', text: 'A summary.' })
      voice.emit({ kind: 'quiet' })
      await askApproval()
      await wait(750)
      expect(spoken()).toEqual(['A request is waiting for you.'])
      await hearSentence()
      await wait(300)
      expect(chatApi.sendMessage).not.toHaveBeenCalled()

      await told({ type: 'permissionResolved', requestId: 'r', allowed: true })
      await wait(2_000)
      expect(chatApi.sendMessage).toHaveBeenCalledOnce()
    })

    it('says in the panel why the voice stopped, until it reads again', async () => {
      const wrapper = await listen()
      await answer('It runs.')

      speech.emit({ kind: 'failed', text: 'macOS stopped the voice.' })
      await wait(300)
      expect(wrapper.get('[data-testid=talk-reading-problem]').text()).toBe('Not read aloud. macOS stopped the voice.')
      expect(microphone(wrapper).text()).toBe('Listening EN')

      await told({ type: 'userMessage', text: 'Go on.' })
      await answer('It is done.', 'n')
      expect(wrapper.find('[data-testid=talk-reading-problem]').exists()).toBe(false)
    })

    it('has a key for the option, the same that Settings changes', async () => {
      const wrapper = await listen()
      const key = wrapper.get('[data-testid=talk-voice]')
      expect([key.attributes('aria-pressed'), key.attributes('title')]).toEqual(['true', 'Answers are read aloud, the default. Click to silence them'])
      await answer('It runs. It is done.')

      await key.trigger('click')
      expect(isReadAloudOn()).toBe(false)
      expect(isReading(wrapper)).toBe(false)
      expect([key.attributes('aria-pressed'), key.attributes('title')]).toEqual(['false', 'Answers are not read aloud, the default. Click to hear them'])

      saveReadAloud(true)
      await wait(0)
      expect(key.attributes('aria-pressed')).toBe('true')
    })

    it('writes to the project when the project has its own, and leaves the application value alone', async () => {
      saveReadAloud(true, PROJECT)
      useConsoleStore().projects = [{ id: PROJECT, title: 'CFA Pure' } as Project]
      const wrapper = await listen()
      const key = wrapper.get('[data-testid=talk-voice]')
      expect(key.attributes('title')).toBe('Answers are read aloud, set in CFA Pure. Click to silence them here')

      await key.trigger('click')

      expect(isReadAloudOn(PROJECT)).toBe(false)
      expect(isReadAloudOn()).toBe(true)
      expect(key.attributes('title')).toBe('Answers are not read aloud, set in CFA Pure. Click to hear them here')
    })

    it('says when the choice cannot be saved, and goes on reading', async () => {
      const wrapper = await listen()
      await answer('It runs. It is done.')
      installStorage({
        getItem: (key) => (key === 'rekall.voice.readAloud' ? 'on' : null),
        setItem: () => {
          throw new Error('The storage is full.')
        }
      })

      await wrapper.get('[data-testid=talk-voice]').trigger('click')

      expect(useToastStore().toasts.map(({ message }) => message)).toEqual(['Could not save your choice'])
      expect(wrapper.get('[data-testid=talk-voice]').attributes('aria-pressed')).toBe('true')
      expect(isReading(wrapper)).toBe(true)
    })

    it('has no such key on a Mac that cannot speak, and reads nothing', async () => {
      delete window.rekallDesktop
      voice = installVoice()
      const wrapper = await listen()
      await answer('It runs.')

      expect(wrapper.find('[data-testid=talk-voice]').exists()).toBe(false)
      expect(wrapper.get('[data-testid=talk-microphone]').text()).toBe('Listening EN')
      expect(isReading(wrapper)).toBe(false)
    })

    describe('what it sends', () => {
      async function sendAloud(): Promise<string> {
        const wrapper = await listen()
        await type(wrapper, 'Is step 2 ready?')
        await wrapper.get('[data-testid=talk-send]').trigger('click')
        await wait(0)
        return chatApi.sendMessage.mock.lastCall?.[1]
      }

      it('names the language the answer is heard in, and shows only what was said', async () => {
        saveVoiceLanguage('it-IT')

        const message = await sendAloud()
        await told({ type: 'userMessage', text: message })

        expect(message).toBe('[Talk]\nAloud: Italian\n\nAt: Review\nAddress: /review\nSaid: Is step 2 ready?')
        expect(panel?.findAll('[data-testid=talk-said-place]').map((place) => place.text())).toEqual(['Review'])
        expect(panel?.get('[data-testid=talk-said]').text()).not.toContain('Aloud')
      })

      it('names no language while the answers are not read', async () => {
        saveReadAloud(false)
        expect(await sendAloud()).toBe('[Talk]\n\nAt: Review\nAddress: /review\nSaid: Is step 2 ready?')
      })

      it('names no language on a Mac that cannot speak', async () => {
        delete window.rekallDesktop
        voice = installVoice()
        expect(await sendAloud()).toBe('[Talk]\n\nAt: Review\nAddress: /review\nSaid: Is step 2 ready?')
      })
    })

    it('introduces the answer that is read, with the pause or alone', async () => {
      const wrapper = await listen()
      const promise = () => wrapper.get('[data-testid=talk-intro-turn]').text()
      expect(promise()).toBe('Stop for 2 s and they are sent. The answer is read to you.')

      saveAutoSend(false)
      await wait(0)
      expect(promise()).toBe('The answer is read to you.')
    })

    describe('while folded', () => {
      const news = (wrapper: VueWrapper) => wrapper.find('[data-testid=talk-bar-news]')

      async function listenFolded(): Promise<VueWrapper> {
        const wrapper = await listen()
        await wrapper.get('[data-testid=talk-fold]').trigger('click')
        return wrapper
      }

      it('shows the speaker, and marks no answer that it reads to its end', async () => {
        const wrapper = await listenFolded()
        const speaker = () => wrapper.get('[data-testid=talk-bar-signal]').find('[data-testid=talk-bar-speaker]').exists()

        await answer('It runs. It is done.')
        await endTurn()
        expect([speaker(), news(wrapper).exists()]).toEqual([true, false])
        await hearSentence()
        await hearSentence()
        await wait(300)

        expect([speaker(), news(wrapper).exists()]).toEqual([false, false])
      })

      it('marks an answer that was cut in, or that holds nothing to hear', async () => {
        const wrapper = await listenFolded()
        await answer('It runs. It is done.')
        await endTurn()
        pressShortcut()
        await wait(0)
        expect(news(wrapper).text()).toBe('1 answer')

        await told({ type: 'userMessage', text: 'Show me.' })
        await answer('```js\nonly = code\n```', 'n')
        await endTurn()
        expect(news(wrapper).text()).toBe('2 answers')
      })
    })
  })
})
