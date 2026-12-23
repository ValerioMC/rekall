import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import PrinciplesPage from '@/features/principles/components/PrinciplesPage.vue'
import * as api from '@/features/principles/api/principles.api'
import { useToastStore } from '@/stores/toast.store'
import { asPrincipleId, asPrincipleSetId, asProjectId } from '@/model/branded'
import type { PrincipleRecord, PrincipleSet } from '@/features/principles/model/principles'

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

const SET_ID = asPrincipleSetId('11111111-1111-4111-8111-111111111111')
const P1_ID = asPrincipleId('22222222-2222-4222-8222-222222222222')
const P2_ID = asPrincipleId('33333333-3333-4333-8333-333333333333')
const VEGA_ID = asProjectId('44444444-4444-4444-8444-444444444444')
const ORION_ID = asProjectId('55555555-5555-4555-8555-555555555555')

const rustSet: PrincipleSet = {
  id: SET_ID,
  name: 'Rust application',
  description: 'How Rust services are written.',
  principles: [
    {
      id: P1_ID,
      title: 'How to divide modules',
      bodyMarkdown: 'Cut by domain.',
      updatedAt: '2026-12-23T10:00:00Z',
      usedBy: [
        { projectId: VEGA_ID, projectTitle: 'Vega', adoptsSet: true },
        { projectId: ORION_ID, projectTitle: 'Orion', adoptsSet: false }
      ]
    }
  ],
  usedBy: [
    { projectId: VEGA_ID, projectTitle: 'Vega', adoptsSet: true },
    { projectId: ORION_ID, projectTitle: 'Orion', adoptsSet: false }
  ]
}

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

  const wrapper = mount(PrinciplesPage, {
    global: {
      plugins: [router],
      stubs: {
        Teleport: true,
        LibrarySubNav: true
      }
    }
  })
  await flushPromises()
  return { wrapper, router }
}

describe('PrinciplesPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    streamListeners.length = 0
  })

  it('creates a new principle in a set and edits an existing one', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rustSet])
    const created: PrincipleRecord = {
      id: P2_ID,
      setId: SET_ID,
      projectId: null,
      title: 'How to handle errors',
      bodyMarkdown: 'Return Result.',
      updatedAt: '2026-12-23T11:00:00Z'
    }
    vi.mocked(api.createSetPrinciple).mockResolvedValue(created)
    vi.mocked(api.updatePrinciple).mockResolvedValue({ ...created, bodyMarkdown: 'Return RekallError.' })

    const { wrapper } = await mountPage(`/principles/${SET_ID}`)

    await wrapper.get('[data-testid="set-new-principle"]').trigger('click')
    await wrapper.get('[data-testid="principle-title-input"]').setValue('How to handle errors')
    await wrapper.get('[data-testid="md-write"]').setValue('Return Result.')
    await wrapper.get('[data-testid="principle-save"]').trigger('click')
    await flushPromises()

    expect(api.createSetPrinciple).toHaveBeenCalledWith(SET_ID, {
      title: 'How to handle errors',
      bodyMarkdown: 'Return Result.'
    })
    expect(wrapper.get('[data-testid="md-read"]').text()).toBe('Return Result.')

    await wrapper.get('[data-testid="principle-mode-write"]').trigger('click')
    await wrapper.get('[data-testid="md-write"]').setValue('Return RekallError.')
    await wrapper.get('[data-testid="principle-save"]').trigger('click')
    await flushPromises()

    expect(api.updatePrinciple).toHaveBeenCalledWith(P2_ID, {
      title: 'How to handle errors',
      bodyMarkdown: 'Return RekallError.'
    })
    expect(wrapper.get('[data-testid="md-read"]').text()).toBe('Return RekallError.')
  })

  it('keeps the typed text and shows the server message when a save is refused', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rustSet])
    vi.mocked(api.updatePrinciple).mockRejectedValue(new Error('A principle with that title already exists'))

    const { wrapper } = await mountPage(`/principles/${SET_ID}?principle=${P1_ID}`)
    const toast = useToastStore()

    await wrapper.get('[data-testid="principle-mode-write"]').trigger('click')
    await wrapper.get('[data-testid="principle-title-input"]').setValue('Duplicate title')
    await wrapper.get('[data-testid="md-write"]').setValue('Unsaved draft text')
    await wrapper.get('[data-testid="principle-save"]').trigger('click')
    await flushPromises()

    expect(toast.toasts.some((item) => item.message.includes('A principle with that title already exists'))).toBe(true)
    expect((wrapper.get('[data-testid="principle-title-input"]').element as HTMLInputElement).value).toBe('Duplicate title')
    expect((wrapper.get('[data-testid="md-write"]').element as HTMLTextAreaElement).value).toBe('Unsaved draft text')
  })

  it('names every affected project in the delete confirmation for a set and for a principle', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rustSet])

    const { wrapper } = await mountPage(`/principles/${SET_ID}`)
    await wrapper.get('[data-testid="set-delete"]').trigger('click')
    expect(wrapper.get('[data-testid="confirm-blast"]').text()).toContain('Vega and Orion')
    expect(wrapper.get('[data-testid="confirm-blast"]').text()).toContain('How to divide modules')

    const { wrapper: detailWrapper } = await mountPage(`/principles/${SET_ID}?principle=${P1_ID}`)
    await detailWrapper.get('[data-testid="principle-delete"]').trigger('click')
    expect(detailWrapper.get('[data-testid="confirm-blast"]').text()).toContain('Vega and Orion')
    expect(detailWrapper.get('[data-testid="confirm-blast"]').text()).toContain('Vega adopts the set')
    expect(detailWrapper.get('[data-testid="confirm-blast"]').text()).toContain('Orion picked this principle')
  })

  it('re-reads the library on any principle stream frame, including project-scoped ones', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rustSet])
    await mountPage('/principles')

    expect(api.fetchPrincipleSets).toHaveBeenCalledTimes(1)
    streamListeners.forEach((cb) => cb({ projectId: VEGA_ID }))
    await flushPromises()

    expect(api.fetchPrincipleSets).toHaveBeenCalledTimes(2)
  })
})
