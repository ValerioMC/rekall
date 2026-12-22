import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import TalkPanel from '@/features/talk/components/TalkPanel.vue'
import { useTalkStore } from '@/features/talk/store/talk.store'
import { useChatStore } from '@/features/chat/store/chat.store'
import type { Terminal } from '@/features/claude/model/terminal'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import { useConsoleStore } from '@/stores/console.store'
import { CHAT_ID, FakeEventSource, MarkdownStub, chatSession } from '../chat/support'
import { installStorage } from '../../support/memoryStorage'
import { TASK, installVoice, talkTask } from './support'

const chatApi = vi.hoisted(() => ({ sendMessage: vi.fn(), interrupt: vi.fn(), answerPermission: vi.fn() }))
const closeTerminal = vi.hoisted(() => vi.fn())

vi.mock('@/features/chat/api/chat.api', () => ({ ...chatApi, chatEventsUrl: () => '/events', parseChatEvent: () => null }))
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

async function openPanel(session: Terminal = chatSession({ mode: 'DISCUSS' })): Promise<VueWrapper> {
  useTalkStore().open(TASK)
  panel = mount(TalkPanel, {
    attachTo: document.body,
    props: { taskId: TASK, session },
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
        { path: '/projects', name: 'projects', component: Blank }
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
})
