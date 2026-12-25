import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import PrinciplesPage from '@/features/principles/components/PrinciplesPage.vue'
import { ApiError } from '@/api/client'
import MoveMenu from '@/features/principles/components/MoveMenu.vue'
import * as api from '@/features/principles/api/principles.api'
import { asPrincipleId } from '@/model/branded'
import type { PrincipleRecord } from '@/features/principles/model/principles'
import {
  DIVIDE_ID,
  ERRORS_ID,
  GENERAL_ID,
  MISTAKE_ID,
  MODULES_ID,
  REST_ID,
  RUST_ID,
  SHELL_ID,
  SQL_ID,
  TAURI_ID,
  VEGA_ID,
  general,
  library,
  topics
} from './principle-fixtures'

vi.mock('@/features/principles/api/principles.api')

const streamListeners: Array<(event: { projectId: string | null }) => void> = []
vi.mock('@/features/principles/composables/usePrincipleStream', () => ({
  usePrincipleStream: (cb: (event: { projectId: string | null }) => void) => {
    streamListeners.push(cb)
  }
}))

vi.mock('@/components/ui/AsyncMarkdownEditor', () => ({
  AsyncMarkdownEditor: defineComponent({
    name: 'AsyncMarkdownEditorStub',
    props: { modelValue: { type: String, default: '' }, readonly: { type: Boolean, default: false } },
    emits: ['update:modelValue'],
    setup(props, { emit }) {
      return () =>
        props.readonly
          ? h('div', { 'data-testid': 'md-read' }, props.modelValue)
          : h('textarea', {
              'data-testid': 'md-write',
              value: props.modelValue,
              onInput: (event: Event) => emit('update:modelValue', (event.target as HTMLTextAreaElement).value)
            })
    }
  })
}))

const NEW_ID = asPrincipleId('77777777-7777-4777-8777-777777777777')

async function mountPage(initialPath: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/principles/:setId?', name: 'principles', component: PrinciplesPage },
      { path: '/projects/:id/principles', name: 'project-detail', component: { template: '<div />' } },
      { path: '/:p(.*)*', component: { template: '<div />' } }
    ]
  })
  await router.push(initialPath)
  await router.isReady()

  const wrapper = mount(
    { template: '<router-view />' },
    { global: { plugins: [router], stubs: { teleport: true, LibrarySubNav: true } } }
  )
  await flushPromises()
  return { wrapper, router }
}

function record(overrides: Partial<PrincipleRecord> = {}): PrincipleRecord {
  return {
    id: NEW_ID,
    setId: TAURI_ID,
    projectId: null,
    topicId: ERRORS_ID,
    title: 'Surface command errors',
    bodyMarkdown: 'Return Result.',
    updatedAt: '2026-12-23T11:00:00Z',
    ...overrides
  }
}

type Page = Awaited<ReturnType<typeof mountPage>>['wrapper']

function columnNames(wrapper: Page): string[] {
  return wrapper.findAll('[data-testid^="map-column-"] .name').map((name) => name.text().replace(/\s*\d+$/, ''))
}

describe('PrinciplesPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    streamListeners.length = 0
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue(library)
    vi.mocked(api.fetchPrincipleTopics).mockResolvedValue(topics)
  })

  it('lists every language with its frameworks, its coverage and who uses it', async () => {
    const { wrapper } = await mountPage('/principles')

    expect(wrapper.get('[data-testid="principles-summary"]').text().replace(/\s+/g, ' ')).toBe(
      '4 principles, 2 languages, 2 frameworks'
    )
    expect(wrapper.find(`[data-testid="shelf-language-${SQL_ID}"]`).exists()).toBe(true)
    expect(wrapper.find(`[data-testid="shelf-framework-${TAURI_ID}"]`).exists()).toBe(true)
    expect(wrapper.get(`[data-testid="coverage-${RUST_ID}-${MODULES_ID}"]`).attributes('title')).toBe('Modules: 1')
    expect(wrapper.get(`[data-testid="coverage-${REST_ID}-${ERRORS_ID}"]`).attributes('title')).toBe('Errors: empty')
    expect(wrapper.get(`[data-testid="shelf-language-${RUST_ID}"]`).html()).toContain('Vega: Whole, 1 left out')
  })

  it('sets General apart, before every language and with no framework to add', async () => {
    const { wrapper } = await mountPage('/principles')
    const shelf = wrapper.get('[data-testid="principle-shelf"]')

    expect(shelf.findAll('.name').map((name) => name.text())).toEqual(['General', 'Rust', 'REST interface', 'Tauri', 'SQL'])
    expect(wrapper.find(`[data-testid="shelf-general-${GENERAL_ID}"]`).exists()).toBe(true)
    expect(wrapper.find(`[data-testid="shelf-new-framework-${GENERAL_ID}"]`).exists()).toBe(false)
  })

  it('shows an empty General as a place to fill beside the languages', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue(library.map((held) => (held.general ? { ...held, principles: [] } : held)))
    const { wrapper } = await mountPage('/principles')

    expect(wrapper.get(`[data-testid="coverage-${GENERAL_ID}-${MODULES_ID}"]`).attributes('title')).toBe('Modules: empty')
    expect(wrapper.find('[data-testid="principles-empty"]').exists()).toBe(false)
  })

  it('opens General on a map of one column and edits only its description', async () => {
    vi.mocked(api.updatePrincipleSet).mockResolvedValue({ ...general, description: 'Rules for all code' })
    const { wrapper, router } = await mountPage(`/principles/${GENERAL_ID}`)

    expect(columnNames(wrapper)).toEqual(['General'])
    expect(wrapper.find('[data-testid="map-new-framework"]').exists()).toBe(false)
    expect(wrapper.get(`[data-testid="map-principle-${MISTAKE_ID}"]`).text()).toContain('Keep what the caller can correct apart.')
    await wrapper.get('[data-testid="map-describe"]').trigger('click')
    await wrapper.get('[data-testid="set-dialog-description"]').setValue('Rules for all code')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.updatePrincipleSet).toHaveBeenCalledWith(GENERAL_ID, { description: 'Rules for all code' })
    expect(wrapper.get('[data-testid="map-about"]').text()).toBe('Rules for all code. Used by Vega.')
    expect(router.currentRoute.value.params['setId']).toBe(GENERAL_ID)
  })

  it('reads a principle of a language with General as the first layer', async () => {
    const { wrapper } = await mountPage(`/principles/${RUST_ID}?principle=${DIVIDE_ID}`)

    const layers = wrapper.findAll('[data-testid^="topic-layer-"]').map((layer) => layer.get('h4').text())
    expect(layers).toEqual(['General any language', 'Rust language', 'REST interface framework', 'Tauri framework'])
  })

  it('opens the map of a language and focuses a framework at its own address', async () => {
    const { wrapper, router } = await mountPage(`/principles/${RUST_ID}`)

    expect(columnNames(wrapper)).toEqual(['Rust', 'REST interface', 'Tauri'])
    expect(wrapper.get('[data-testid="map-about"]').text()).toBe('Any project written in Rust. Used by Vega and Orion.')

    await wrapper.get(`[data-testid="segment-${TAURI_ID}"]`).trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.params['setId']).toBe(TAURI_ID)
    expect(columnNames(wrapper)).toEqual(['Rust', 'Tauri', 'REST interface'])
    expect(wrapper.get(`[data-testid="map-principle-${SHELL_ID}"]`).text()).toContain('The window draws.')
  })

  it('finds in titles and texts across languages and opens what it found', async () => {
    const { wrapper, router } = await mountPage('/principles')

    await wrapper.get('[data-testid="tree-find"]').setValue('window')

    expect(wrapper.get('[data-testid="principles-summary"]').text().replace(/\s+/g, ' ')).toBe(
      '1 principle says “window”, in titles and texts'
    )
    await wrapper.get(`[data-testid="find-hit-${SHELL_ID}"]`).trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe(`/principles/${TAURI_ID}?principle=${SHELL_ID}`)
    expect(wrapper.get('[data-testid="principle-heading"]').text()).toBe('Keep the shell thin')
  })

  it('says an address it does not know and leads back', async () => {
    const { wrapper } = await mountPage(`/principles/${NEW_ID}`)

    expect(wrapper.get('[data-testid="principles-unknown"]').text()).toContain('not in the library')
    expect(wrapper.get('[data-testid="principles-unknown"] a').attributes('href')).toBe('/principles')
  })

  it('invites a first principle or language when the library holds neither', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([{ ...general, principles: [] }])
    const { wrapper } = await mountPage('/principles')

    expect(wrapper.get('[data-testid="principles-empty"]').text()).toContain('/rk project:your-project')
    expect(wrapper.find(`[data-testid="shelf-general-${GENERAL_ID}"]`).exists()).toBe(true)
    await wrapper.get('[data-testid="principles-empty-language"]').trigger('click')
    expect(wrapper.find('[data-testid="set-dialog-name"]').exists()).toBe(true)

    await wrapper.get('[data-testid="principles-empty-write"]').trigger('click')
    expect(wrapper.find(`[data-testid="place-${GENERAL_ID}-${MODULES_ID}"]`).exists()).toBe(true)
  })

  it('writes a principle from a cell, with its place and topic preset, then edits only what changed', async () => {
    vi.mocked(api.createSetPrinciple).mockResolvedValue(record())
    vi.mocked(api.updatePrinciple).mockResolvedValue(record({ bodyMarkdown: 'Return RekallError.' }))
    const { wrapper, router } = await mountPage(`/principles/${RUST_ID}`)

    await wrapper.get(`[data-testid="map-add-${TAURI_ID}-${ERRORS_ID}"]`).trigger('click')
    await wrapper.get('[data-testid="principle-title-input"]').setValue('Surface command errors')
    await wrapper.get('[data-testid="md-write"]').setValue('Return Result.')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.createSetPrinciple).toHaveBeenCalledWith(TAURI_ID, {
      title: 'Surface command errors',
      bodyMarkdown: 'Return Result.',
      topicId: ERRORS_ID
    })
    expect(router.currentRoute.value.query['principle']).toBe(NEW_ID)
  })

  it('shows a taken title on the field and keeps the text', async () => {
    vi.mocked(api.updatePrinciple).mockRejectedValue(new ApiError(409, 'Rust already has this title.', 'x'))
    const { wrapper } = await mountPage(`/principles/${RUST_ID}?principle=${DIVIDE_ID}`)

    await wrapper.get('[data-testid="principle-edit"]').trigger('click')
    await wrapper.get('[data-testid="principle-title-input"]').setValue('Return errors as values')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.updatePrinciple).toHaveBeenCalledWith(DIVIDE_ID, { title: 'Return errors as values' })
    expect(wrapper.get('[data-testid="principle-title-error"]').text()).toContain('Rust already has this title.')
    expect((wrapper.get('[data-testid="principle-title-input"]').element as HTMLInputElement).value).toBe(
      'Return errors as values'
    )
  })

  it('asks before leaving unsaved text', async () => {
    const { wrapper, router } = await mountPage(`/principles/${RUST_ID}`)
    await wrapper.get('[data-testid="map-write"]').trigger('click')
    await wrapper.get('[data-testid="principle-title-input"]').setValue('Half written')

    await wrapper.get('[data-testid="principle-cancel"]').trigger('click')

    expect(wrapper.text()).toContain('Discard your edits?')
    expect(wrapper.find('[data-testid="principle-title-input"]').exists()).toBe(true)
    expect(router.currentRoute.value.params['setId']).toBe(RUST_ID)
  })

  async function chooseMove(wrapper: Page, testid: string): Promise<void> {
    await wrapper.get('[data-testid="move-menu-trigger"]').trigger('click')
    await flushPromises()
    await wrapper.getComponent(MoveMenu).get(`[data-testid="${testid}"]`).trigger('click')
    await flushPromises()
  }

  it('names who a move to a framework affects, and moves only when accepted', async () => {
    vi.mocked(api.updatePrinciple).mockResolvedValue(record({ id: DIVIDE_ID }))
    const { wrapper } = await mountPage(`/principles/${RUST_ID}?principle=${DIVIDE_ID}`)

    await chooseMove(wrapper, `move-to-set-${TAURI_ID}`)
    expect(wrapper.get('[data-testid="move-confirm"]').text()).toContain('stops receiving it')
    await wrapper.get('[data-testid="move-cancel"]').trigger('click')
    expect(api.updatePrinciple).not.toHaveBeenCalled()

    await chooseMove(wrapper, `move-to-set-${TAURI_ID}`)
    await wrapper.get('[data-testid="move-accept"]').trigger('click')
    await flushPromises()

    expect(api.updatePrinciple).toHaveBeenCalledWith(DIVIDE_ID, { setId: TAURI_ID })
  })

  it('moves a principle of a language to General', async () => {
    vi.mocked(api.updatePrinciple).mockResolvedValue(record({ id: DIVIDE_ID, setId: GENERAL_ID }))
    const { wrapper } = await mountPage(`/principles/${RUST_ID}?principle=${DIVIDE_ID}`)

    await chooseMove(wrapper, `move-to-set-${GENERAL_ID}`)
    await wrapper.get('[data-testid="move-accept"]').trigger('click')
    await flushPromises()

    expect(api.updatePrinciple).toHaveBeenCalledWith(DIVIDE_ID, { setId: GENERAL_ID })
  })

  it('moves to another topic at once', async () => {
    vi.mocked(api.updatePrinciple).mockResolvedValue(record({ id: DIVIDE_ID, setId: RUST_ID }))
    const { wrapper } = await mountPage(`/principles/${RUST_ID}?principle=${DIVIDE_ID}`)

    await chooseMove(wrapper, `move-to-topic-${ERRORS_ID}`)

    expect(wrapper.find('[data-testid="move-confirm"]').exists()).toBe(false)
    expect(api.updatePrinciple).toHaveBeenCalledWith(DIVIDE_ID, { topicId: ERRORS_ID })
  })

  it('moves a principle dragged onto another cell', async () => {
    vi.mocked(api.updatePrinciple).mockResolvedValue(record({ id: DIVIDE_ID, setId: RUST_ID }))
    const { wrapper } = await mountPage(`/principles/${RUST_ID}`)

    await wrapper.get(`[data-testid="map-principle-${DIVIDE_ID}"]`).trigger('dragstart')
    await wrapper.get(`[data-testid="map-cell-${RUST_ID}-${ERRORS_ID}"]`).trigger('drop')
    await flushPromises()

    expect(api.updatePrinciple).toHaveBeenCalledWith(DIVIDE_ID, { topicId: ERRORS_ID })
  })

  it('names every affected project before deleting a principle', async () => {
    const { wrapper } = await mountPage(`/principles/${RUST_ID}?principle=${DIVIDE_ID}`)

    await wrapper.get('[data-testid="principle-delete"]').trigger('click')

    expect(wrapper.get('[data-testid="confirm-blast"]').text()).toContain('Vega and Orion')
    expect(wrapper.get('[data-testid="confirm-blast"]').text()).toContain('Orion picked this principle')
  })

  it('re-reads the library on any principle stream frame, including project-scoped ones', async () => {
    await mountPage('/principles')

    expect(api.fetchPrincipleSets).toHaveBeenCalledTimes(1)
    streamListeners.forEach((cb) => cb({ projectId: VEGA_ID }))
    await flushPromises()

    expect(api.fetchPrincipleSets).toHaveBeenCalledTimes(2)
  })
})
