import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { subscribeToFrame } from '@/common/stream/consoleEventStream'
import { openTerminal } from '@/features/claude/api/terminal.api'
import { usePrincipleDiscussion } from '@/features/principles/composables/usePrincipleDiscussion'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import type { TerminalId } from '@/model/branded'
import { SESSION_ID, discussionSession } from './discussion-fixtures'
import { ERRORS_ID, TAURI_ID, VEGA_ID, library, topics } from './principle-fixtures'

vi.mock('@/features/claude/api/terminal.api', () => ({
  openTerminal: vi.fn(),
  fetchTerminals: vi.fn(),
  closeTerminal: vi.fn(),
  sendTerminalInput: vi.fn()
}))

vi.mock('@/common/stream/consoleEventStream', () => ({ subscribeToFrame: vi.fn(() => () => undefined) }))

const asked = { projectId: VEGA_ID, idea: 'Keep handlers thin', place: TAURI_ID, topicId: ERRORS_ID }

async function setup(path = '/principles') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/principles/:setId?', name: 'principles', component: { template: '<div />' } }]
  })
  await router.push(path)
  let discussion!: ReturnType<typeof usePrincipleDiscussion>
  mount(
    defineComponent({
      setup() {
        discussion = usePrincipleDiscussion()
        return () => h('div')
      }
    }),
    { global: { plugins: [router] } }
  )
  return { discussion, router }
}

describe('a principle discussion', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    const store = usePrincipleLibraryStore()
    store.sets = library
    store.topics = topics
  })

  it('opens a session on the project with the idea and its place, and shows it where the library already is', async () => {
    vi.mocked(openTerminal).mockResolvedValue(discussionSession())
    const { discussion, router } = await setup('/principles/rust?focus=language')
    await discussion.begin({ setId: TAURI_ID, topicId: ERRORS_ID })
    discussion.idea.value = asked.idea

    await discussion.start(asked)
    await flushPromises()

    expect(openTerminal).toHaveBeenCalledWith(
      { projectId: VEGA_ID },
      expect.objectContaining({
        mode: 'DISCUSS_PRINCIPLE',
        request: 'Keep handlers thin',
        principle: { language: 'Rust', framework: 'Tauri', topic: 'Errors' }
      })
    )
    expect(router.currentRoute.value.fullPath).toBe(`/principles/rust?focus=language&session=${SESSION_ID}`)
    expect(discussion.shown.value?.id).toBe(SESSION_ID)
    expect(discussion.idea.value).toBe('')
  })

  it('keeps the idea and the panel when the session cannot open', async () => {
    vi.mocked(openTerminal).mockRejectedValue(new Error('No Claude Code on this machine.'))
    const { discussion } = await setup()
    await discussion.begin({ setId: null, topicId: null })
    discussion.idea.value = asked.idea

    await discussion.start(asked)

    expect(discussion.idea.value).toBe('Keep handlers thin')
    expect(discussion.starting.value).toEqual({ setId: null, topicId: null })
    expect(discussion.shown.value).toBeNull()
  })

  it('gives the panel to a discussion opened from elsewhere, and keeps the idea for later', async () => {
    const { discussion, router } = await setup()
    await discussion.begin({ setId: null, topicId: null })
    discussion.idea.value = asked.idea
    useTerminalStore().upsert(discussionSession())

    await router.push(`/principles?session=${SESSION_ID}`)
    await flushPromises()
    await discussion.hide()

    expect(discussion.starting.value).toBeNull()
    expect(discussion.idea.value).toBe('Keep handlers thin')
  })

  it('hides the discussion and leaves it running', async () => {
    useTerminalStore().upsert(discussionSession())
    const { discussion, router } = await setup(`/principles?view=manage&session=${SESSION_ID}`)
    expect(discussion.shown.value?.id).toBe(SESSION_ID)

    await discussion.hide()

    expect(router.currentRoute.value.fullPath).toBe('/principles?view=manage')
    expect(discussion.shown.value).toBeNull()
    expect(discussion.live.value.map((session) => session.id)).toEqual([SESSION_ID])
  })

  it('hears whether the session works or waits, which nothing else in the library follows', async () => {
    useTerminalStore().upsert(discussionSession({ chatState: 'working' }))
    const { discussion } = await setup()
    const [frame, listener] = vi.mocked(subscribeToFrame).mock.calls[0]!

    listener({
      data: JSON.stringify({ terminalId: SESSION_ID, taskId: null, projectId: VEGA_ID, state: 'idle', awaitingPermission: false })
    } as MessageEvent<string>)

    expect(frame).toBe('chat-session')
    expect(discussion.live.value[0]?.chatState).toBe('idle')
  })

  it('shows neither an ended discussion nor a session of another kind', async () => {
    const terminals = useTerminalStore()
    terminals.upsert(discussionSession({ live: false }))
    terminals.upsert(discussionSession({ id: 'other' as TerminalId, mode: 'HARVEST' }))
    const { discussion } = await setup('/principles?session=other')

    expect(discussion.live.value).toEqual([])
    expect(discussion.shown.value).toBeNull()
  })
})
