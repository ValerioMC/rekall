import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import PrinciplesPage from '@/features/principles/components/PrinciplesPage.vue'
import * as api from '@/features/principles/api/principles.api'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useConsoleStore } from '@/stores/console.store'
import type { PrincipleSet, ProjectPrinciples } from '@/features/principles/model/principles'
import type { Terminal } from '@/features/claude/model/terminal'
import { AFTER, SESSION_ID, discussionSession, followsNothing, vega } from './discussion-fixtures'
import {
  DIVIDE_ID,
  ERRORS_ID,
  GENERAL_ID,
  MODULES_ID,
  RUST_ID,
  SHELL_ID,
  TAURI_ID,
  VALUES_ID,
  VEGA_ID,
  library,
  principle,
  topics,
  vegaWhole
} from './principle-fixtures'

vi.mock('@/features/principles/api/principles.api')
vi.mock('@/features/claude/api/terminal.api', () => ({
  openTerminal: vi.fn(),
  fetchTerminals: vi.fn(),
  closeTerminal: vi.fn(),
  sendTerminalInput: vi.fn()
}))

const listeners: Array<(event: { projectId: string | null }) => void> = []
vi.mock('@/features/principles/composables/usePrincipleStream', () => ({
  usePrincipleStream: (listener: (event: { projectId: string | null }) => void) => {
    listeners.push(listener)
  }
}))

const stubs = {
  teleport: true,
  LibrarySubNav: true,
  ChatConversation: { props: ['session'], template: '<div data-testid="discussion-chat">{{ session.id }}</div>' }
}

function withTauri(principles: PrincipleSet['principles']): PrincipleSet[] {
  return library.map((set) => (set.id === TAURI_ID ? { ...set, principles } : set))
}

const kept = principle({ id: VALUES_ID, title: 'Keep the shell thin' })
const fresh = principle({ id: SHELL_ID, title: 'Map errors once', topicId: ERRORS_ID, createdAt: AFTER, updatedAt: AFTER })

async function mountPage(path: string, sessions: Terminal[] = [discussionSession()]) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/principles/:setId?', name: 'principles', component: PrinciplesPage },
      { path: '/:p(.*)*', component: { template: '<div />' } }
    ]
  })
  useConsoleStore().projects = [vega]
  sessions.forEach((session) => useTerminalStore().upsert(session))
  await router.push(path)
  const wrapper = mount({ template: '<router-view />' }, { global: { plugins: [router], stubs }, attachTo: document.body })
  await flushPromises()
  return { wrapper, router }
}

type Page = Awaited<ReturnType<typeof mountPage>>['wrapper']

async function save(sets: PrincipleSet[], choice: ProjectPrinciples = followsNothing): Promise<void> {
  vi.mocked(api.fetchPrincipleSets).mockResolvedValue(sets)
  vi.mocked(api.fetchProjectPrinciples).mockResolvedValue(choice)
  listeners.forEach((listener) => listener({ projectId: null }))
  await flushPromises()
}

const goldKeys = (page: Page): string[] => page.findAll('.key-gold').map((key) => key.text())
const shownPath = `/principles/${RUST_ID}?session=${SESSION_ID}`

describe('a principle discussion beside the library', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    setActivePinia(createPinia())
    vi.clearAllMocks()
    listeners.length = 0
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue(withTauri([kept]))
    vi.mocked(api.fetchPrincipleTopics).mockResolvedValue(topics)
    vi.mocked(api.fetchProjectPrinciples).mockResolvedValue(followsNothing)
  })

  it('asks for a new principle with the one gold key, and writes by hand with a quieter one', async () => {
    const { wrapper } = await mountPage('/principles', [])

    expect(goldKeys(wrapper)).toEqual(['New principle'])
    await wrapper.get('[data-testid="principles-new"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="principle-start"]').exists()).toBe(true)
    expect(goldKeys(wrapper)).toEqual(['Start discussion'])
    expect(document.activeElement).toBe(wrapper.get('[data-testid="principle-idea"]').element)
  })

  it('starts from a square with its place filled in, and marks the square', async () => {
    const { wrapper } = await mountPage(`/principles/${RUST_ID}`, [])

    await wrapper.get(`[data-testid="map-discuss-${TAURI_ID}-${ERRORS_ID}"]`).trigger('click')
    await flushPromises()

    expect(wrapper.get<HTMLSelectElement>('[data-testid="principle-place"] select').element.value).toBe(TAURI_ID)
    expect(wrapper.get(`[data-testid="map-spot-${TAURI_ID}-${ERRORS_ID}"]`).text()).toBe('Starts here')
  })

  it('keeps the idea when the panel is closed and opened again', async () => {
    const { wrapper } = await mountPage('/principles', [])
    await wrapper.get('[data-testid="principles-new"]').trigger('click')
    await wrapper.get('[data-testid="principle-idea"]').setValue('Keep handlers thin')

    await wrapper.get('[data-testid="discussion-hide"]').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.get('[data-testid="principles-new"]').element)
    await wrapper.get('[data-testid="principles-new"]').trigger('click')

    expect(wrapper.get<HTMLTextAreaElement>('[data-testid="principle-idea"]').element.value).toBe('Keep handlers thin')
  })

  it('shows the discussion with its idea and its square, and saves with the sentence the session waits for', async () => {
    const { wrapper } = await mountPage(shownPath)
    const sendCommand = vi.spyOn(useTerminalStore(), 'sendCommand').mockResolvedValue()

    expect(wrapper.get('[data-testid="discussion-chat"]').text()).toBe(SESSION_ID)
    expect(wrapper.get('[data-testid="discussion-subject"]').text()).toContain('Keep handlers thin')
    expect(wrapper.get(`[data-testid="map-spot-${TAURI_ID}-${ERRORS_ID}"]`).text()).toBe('Being discussed')
    expect(goldKeys(wrapper)).toEqual(['Save principle'])

    await wrapper.get('[data-testid="discussion-submit"]').trigger('click')
    expect(sendCommand).toHaveBeenCalledWith(SESSION_ID, 'Save the agreed principle.')
  })

  it('stays beside the library as it is browsed', async () => {
    const { wrapper, router } = await mountPage(shownPath)

    await router.push(`/principles/${GENERAL_ID}`)
    await flushPromises()

    expect(router.currentRoute.value.query['session']).toBe(SESSION_ID)
    expect(wrapper.find('[data-testid="principle-discussion"]').exists()).toBe(true)
  })

  it('keeps a hidden discussion in reach, as the one gold key', async () => {
    const { wrapper } = await mountPage(shownPath)

    await wrapper.get('[data-testid="discussion-hide"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="principle-discussion"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="principle-discussion-strip"]').text()).toContain('Claude Code answered on Vega and waits for you.')
    expect(goldKeys(wrapper)).toEqual(['Show discussion'])
    expect(document.activeElement?.textContent?.trim()).toBe('Show discussion')

    await wrapper.get('[data-testid="principle-discussion-show"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="principle-discussion"]').exists()).toBe(true)
  })

  it('shows what the session saved without a reload, and offers to follow its set', async () => {
    const { wrapper } = await mountPage(shownPath)
    expect(wrapper.find('[data-testid="principle-outcome"]').exists()).toBe(false)

    await save(withTauri([kept, fresh]))

    const outcome = wrapper.get('[data-testid="principle-outcome"]')
    expect(outcome.text()).toContain('Saved in Tauri, under Errors')
    expect(outcome.text()).toContain('Map errors once')
    expect(outcome.get('[data-testid="outcome-offer"]').text()).toContain('its 2 principles, and any added later')
    expect(goldKeys(wrapper)).toEqual(['Follow'])
  })

  it('follows the set whole and keeps every other choice, read just before', async () => {
    const { wrapper } = await mountPage(shownPath)
    await save(withTauri([kept, fresh]))
    const elsewhere = { ...followsNothing, setIds: [GENERAL_ID], principleIds: [DIVIDE_ID, VALUES_ID], leftOutIds: [] }
    vi.mocked(api.fetchProjectPrinciples).mockResolvedValue(elsewhere)
    vi.mocked(api.replaceProjectPrinciplesAdoption).mockResolvedValue({ ...followsNothing, setIds: [GENERAL_ID, TAURI_ID], principleIds: [DIVIDE_ID] })

    await wrapper.get('[data-testid="outcome-follow"]').trigger('click')
    await flushPromises()

    expect(api.replaceProjectPrinciplesAdoption).toHaveBeenCalledWith(VEGA_ID, {
      setIds: [GENERAL_ID, TAURI_ID],
      principleIds: [DIVIDE_ID],
      leftOutIds: []
    })
    expect(wrapper.find('[data-testid="outcome-follow"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="outcome-reach"]').text()).toContain('Vega follows Tauri whole')
  })

  it('does not offer to follow what already reaches the project', async () => {
    const { wrapper } = await mountPage(shownPath)

    await save(withTauri([kept, fresh]), { ...followsNothing, setIds: [TAURI_ID] })

    expect(wrapper.find('[data-testid="outcome-follow"]').exists()).toBe(false)
  })

  it('names the projects that receive a rewritten principle', async () => {
    const { wrapper } = await mountPage(shownPath)

    await save(withTauri([{ ...kept, updatedAt: AFTER, usedBy: [vegaWhole] }]), { ...followsNothing, setIds: [TAURI_ID] })

    expect(wrapper.get('[data-testid="principle-outcome"]').text()).toContain('Rewritten in Tauri, under Modules')
    expect(wrapper.get('[data-testid="outcome-receivers"]').text()).toMatch(/1 project receives the new text.*Vega/s)
  })

  it('says a principle of the project itself reaches only it', async () => {
    const { wrapper } = await mountPage(shownPath)
    const own = { id: SHELL_ID, topicId: MODULES_ID, topic: 'Modules', title: 'Name channels', bodyMarkdown: '', createdAt: AFTER, updatedAt: AFTER }

    await save(withTauri([kept]), { ...followsNothing, groups: [{ origin: { kind: 'PROJECT' }, principles: [own] }] })

    expect(wrapper.get('[data-testid="principle-outcome"]').text()).toContain('Only Vega receives it')
  })
})
