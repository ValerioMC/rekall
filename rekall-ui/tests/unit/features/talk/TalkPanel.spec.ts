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
import { useDictationStore } from '@/features/voice/store/dictation.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import { useConsoleStore } from '@/stores/console.store'
import { CHAT_ID, FakeEventSource, MarkdownStub, chatSession } from '../chat/support'
import { page } from '../knowledge/knowledge-fixtures'
import { installStorage } from '../../support/memoryStorage'
import { installVoice } from '../voice/support'
import { ON_KNOWLEDGE, ON_TASK, PROJECT, projectSession, talkProject, talkTask } from './support'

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
        { path: '/projects/:id/:tab?/:view?/:record?/:sub?', name: 'project-detail', component: Blank }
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
})
