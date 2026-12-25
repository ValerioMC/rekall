import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ProjectPrinciplesTab from '@/features/principles/components/ProjectPrinciplesTab.vue'
import * as api from '@/features/principles/api/principles.api'
import { ApiError } from '@/api/client'
import type { PrincipleRecord, ProjectPrinciples } from '@/features/principles/model/principles'
import { asPrincipleId, asPrincipleSetId } from '@/model/branded'
import {
  DIVIDE_ID,
  ERRORS_ID,
  MODULES_ID,
  RUST_ID,
  TAURI_ID,
  VALUES_ID,
  VEGA_ID,
  library,
  topics
} from './principle-fixtures'

vi.mock('@/features/principles/api/principles.api')

const listeners: Array<(event: { projectId: string | null }) => void> = []
vi.mock('@/features/principles/composables/usePrincipleStream', () => ({
  usePrincipleStream: (listener: (event: { projectId: string | null }) => void) => {
    listeners.push(listener)
  }
}))

vi.mock('@/components/ui/AsyncMarkdownEditor', () => ({
  AsyncMarkdownEditor: defineComponent({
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

const OWN_ID = asPrincipleId('77777777-7777-4777-8777-777777777777')
const SQL = asPrincipleSetId('11111111-1111-4111-8111-444444444444')

const nothing: ProjectPrinciples = { setIds: [], principleIds: [], leftOutIds: [], groups: [], totalCharacters: 0 }

const divide = { id: DIVIDE_ID, topicId: MODULES_ID, topic: 'Modules', title: 'Divide modules by domain', bodyMarkdown: 'Cut by domain.' }
const values = { id: VALUES_ID, topicId: ERRORS_ID, topic: 'Errors', title: 'Return errors as values', bodyMarkdown: 'Return a Result.' }
const channel = { id: OWN_ID, topicId: ERRORS_ID, topic: 'Errors', title: 'Name a channel', bodyMarkdown: 'Use kebab-case.' }

const rustWhole: ProjectPrinciples = {
  setIds: [RUST_ID],
  principleIds: [],
  leftOutIds: [],
  groups: [
    { origin: { kind: 'SET', id: RUST_ID, name: 'Rust', language: null, adopted: true }, principles: [divide, values] },
    { origin: { kind: 'PROJECT' }, principles: [channel] }
  ],
  totalCharacters: 45
}

async function mountTab(current: ProjectPrinciples) {
  vi.mocked(api.fetchProjectPrinciples).mockResolvedValue(current)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/principles/:setId?', name: 'principles', component: { template: '<div />' } },
      { path: '/:p(.*)*', component: { template: '<div />' } }
    ]
  })
  await router.push('/')
  const wrapper = mount(ProjectPrinciplesTab, {
    props: { project: { id: VEGA_ID, title: 'Vega' } },
    global: { plugins: [router], stubs: { teleport: true } }
  })
  await flushPromises()
  return { wrapper, router }
}

type Tab = Awaited<ReturnType<typeof mountTab>>['wrapper']

async function choose(wrapper: Tab, setId: string, use: 'none' | 'chosen' | 'whole') {
  await wrapper.get(`[data-testid="use-${setId}-${use}"]`).trigger('change')
  await flushPromises()
}

function checked(wrapper: Tab, testid: string): boolean {
  return (wrapper.get(`[data-testid="${testid}"]`).element as HTMLInputElement).checked
}

describe('ProjectPrinciplesTab', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    listeners.length = 0
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue(library)
    vi.mocked(api.fetchPrincipleTopics).mockResolvedValue(topics)
  })

  it('takes a language whole and shows what applies in columns', async () => {
    vi.mocked(api.replaceProjectPrinciplesAdoption).mockResolvedValue(rustWhole)
    const { wrapper } = await mountTab(nothing)
    expect(wrapper.get('[data-testid="project-principles-summary"]').text()).toBe('Sessions of Vega receive no principles.')

    await choose(wrapper, RUST_ID, 'whole')

    expect(api.replaceProjectPrinciplesAdoption).toHaveBeenCalledWith(VEGA_ID, { setIds: [RUST_ID], principleIds: [], leftOutIds: [] })
    expect(wrapper.get(`[data-testid="words-${RUST_ID}"]`).text()).toContain('Whole: all 2, and any added later.')
    expect(wrapper.get(`[data-testid="map-column-${RUST_ID}"]`).text()).toContain('Return errors as values')
    expect(wrapper.get('[data-testid="map-column-own"]').text()).toContain('wins on this topic')
    expect(wrapper.get('[data-testid="project-principles-summary"]').text()).toContain('45 characters')
  })

  it('leaves one principle of a whole language out', async () => {
    vi.mocked(api.replaceProjectPrinciplesAdoption).mockResolvedValue({ ...rustWhole, leftOutIds: [VALUES_ID] })
    const { wrapper } = await mountTab(rustWhole)

    await wrapper.get(`[data-testid="open-${RUST_ID}"]`).trigger('click')
    await wrapper.get(`[data-testid="tick-${VALUES_ID}"] input`).setValue(false)
    await flushPromises()

    expect(api.replaceProjectPrinciplesAdoption).toHaveBeenCalledWith(VEGA_ID, { setIds: [RUST_ID], principleIds: [], leftOutIds: [VALUES_ID] })
    expect(wrapper.get(`[data-testid="words-${RUST_ID}"]`).text()).toContain('Whole, 1 left out: 1 of 2')
  })

  it('ticks a whole topic of a language it does not take', async () => {
    vi.mocked(api.replaceProjectPrinciplesAdoption).mockResolvedValue({ ...nothing, principleIds: [DIVIDE_ID] })
    const { wrapper } = await mountTab(nothing)

    await choose(wrapper, RUST_ID, 'chosen')
    expect(api.replaceProjectPrinciplesAdoption).not.toHaveBeenCalled()
    await wrapper.get(`[data-testid="tick-topic-${MODULES_ID}"] input`).setValue(true)
    await flushPromises()

    expect(api.replaceProjectPrinciplesAdoption).toHaveBeenCalledWith(VEGA_ID, { setIds: [], principleIds: [DIVIDE_ID], leftOutIds: [] })
    expect(checked(wrapper, `use-${RUST_ID}-chosen`)).toBe(true)
  })

  it('puts the choice back when the server refuses it', async () => {
    vi.mocked(api.replaceProjectPrinciplesAdoption).mockRejectedValue(new ApiError(400, 'Refused', 'x'))
    const { wrapper } = await mountTab(nothing)

    await choose(wrapper, TAURI_ID, 'whole')

    expect(checked(wrapper, `use-${TAURI_ID}-none`)).toBe(true)
    expect(checked(wrapper, `use-${TAURI_ID}-whole`)).toBe(false)
  })

  it('opens a shared principle in the library', async () => {
    const { wrapper, router } = await mountTab(rustWhole)

    await wrapper.get(`[data-testid="map-principle-${DIVIDE_ID}"]`).trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.fullPath).toBe(`/principles/${RUST_ID}?principle=${DIVIDE_ID}`)
  })

  it('writes an own principle under the topic of the square it was opened from', async () => {
    vi.mocked(api.createProjectPrinciple).mockResolvedValue({} as PrincipleRecord)
    const { wrapper } = await mountTab(rustWhole)

    await wrapper.get(`[data-testid="map-add-own-${MODULES_ID}"]`).trigger('click')
    await wrapper.get('[data-testid="principle-title-input"]').setValue('One crate per layer')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.createProjectPrinciple).toHaveBeenCalledWith(VEGA_ID, { title: 'One crate per layer', bodyMarkdown: '', topicId: MODULES_ID })
    expect(wrapper.find('[data-testid="principle-map"]').exists()).toBe(true)
  })

  it('moves an own principle into the library, saying who else starts to receive it', async () => {
    vi.mocked(api.updatePrinciple).mockResolvedValue({} as PrincipleRecord)
    const { wrapper } = await mountTab(rustWhole)

    await wrapper.get(`[data-testid="map-principle-${OWN_ID}"]`).trigger('click')
    await wrapper.get('[data-testid="own-promote"]').trigger('click')
    await wrapper.get(`[data-testid="promote-to-${SQL}"]`).trigger('change')
    expect(wrapper.get('[data-testid="promote-receivers"]').text()).toContain('No other project takes SQL whole.')
    await wrapper.get('[data-testid="promote-confirm"]').trigger('click')
    await flushPromises()

    expect(api.updatePrinciple).toHaveBeenCalledWith(OWN_ID, {
      title: 'Name a channel',
      bodyMarkdown: 'Use kebab-case.',
      topicId: ERRORS_ID,
      setId: SQL
    })
  })

  it('keeps unsaved text through a reload and asks before dropping it', async () => {
    const { wrapper } = await mountTab(rustWhole)
    await wrapper.get('[data-testid="own-new"]').trigger('click')
    await wrapper.get('[data-testid="principle-title-input"]').setValue('Half written')

    listeners[0]!({ projectId: null })
    await flushPromises()
    await wrapper.get('[data-testid="own-back"]').trigger('click')

    expect((wrapper.get('[data-testid="principle-title-input"]').element as HTMLInputElement).value).toBe('Half written')
    expect(wrapper.text()).toContain('Discard your edits?')
    expect(api.fetchProjectPrinciples).toHaveBeenCalledTimes(1)
  })
})
