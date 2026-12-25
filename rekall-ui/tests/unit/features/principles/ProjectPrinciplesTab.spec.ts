import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ProjectPrinciplesTab from '@/features/principles/components/ProjectPrinciplesTab.vue'
import * as api from '@/features/principles/api/principles.api'
import { useToastStore } from '@/stores/toast.store'
import { asPrincipleId, asPrincipleSetId, asPrincipleTopicId, asProjectId } from '@/model/branded'
import type { PrincipleRecord, PrincipleSet, ProjectPrinciples } from '@/features/principles/model/principles'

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

const TOPIC_ID = asPrincipleTopicId('99999999-9999-4999-8999-111111111111')
const PROJECT_ID = asProjectId('44444444-4444-4444-8444-444444444444')
const SET_ID = asPrincipleSetId('11111111-1111-4111-8111-111111111111')
const P1_ID = asPrincipleId('22222222-2222-4222-8222-222222222222')
const P2_ID = asPrincipleId('33333333-3333-4333-8333-333333333333')
const OWN_ID = asPrincipleId('66666666-6666-4666-8666-666666666666')

const rustSet: PrincipleSet = {
  id: SET_ID,
  parentId: null,
  name: 'Rust application',
  description: 'How Rust services are written.',
  principles: [
    {
      id: P1_ID,
      topicId: TOPIC_ID,
      title: 'How to divide modules',
      bodyMarkdown: 'Cut by domain.',
      updatedAt: '2026-12-23T10:00:00Z',
      usedBy: [],
      leftOutBy: []
    },
    {
      id: P2_ID,
      topicId: TOPIC_ID,
      title: 'How to handle errors',
      bodyMarkdown: 'Return Result.',
      updatedAt: '2026-12-23T10:00:00Z',
      usedBy: [],
      leftOutBy: []
    }
  ],
  usedBy: []
}

const emptyChoice: ProjectPrinciples = {
  setIds: [],
  principleIds: [],
  leftOutIds: [],
  groups: [],
  totalCharacters: 0
}

const adoptedChoice: ProjectPrinciples = {
  setIds: [SET_ID],
  principleIds: [],
  leftOutIds: [],
  groups: [
    {
      origin: { kind: 'SET', id: SET_ID, name: 'Rust application', language: null, adopted: true },
      principles: [
        { id: P1_ID, topicId: TOPIC_ID, topic: 'Modules', title: 'How to divide modules', bodyMarkdown: 'Cut by domain.' },
        { id: P2_ID, topicId: TOPIC_ID, topic: 'Modules', title: 'How to handle errors', bodyMarkdown: 'Return Result.' }
      ]
    }
  ],
  totalCharacters: 28
}

const pickedChoice: ProjectPrinciples = {
  setIds: [],
  principleIds: [P1_ID],
  leftOutIds: [],
  groups: [
    {
      origin: { kind: 'SET', id: SET_ID, name: 'Rust application', language: null, adopted: false },
      principles: [{ id: P1_ID, topicId: TOPIC_ID, topic: 'Modules', title: 'How to divide modules', bodyMarkdown: 'Cut by domain.' }]
    }
  ],
  totalCharacters: 14
}

async function mountTab() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/principles/:setId?', name: 'principles', component: { template: '<div />' } },
      { path: '/:p(.*)*', component: { template: '<div />' } }
    ]
  })
  await router.push('/')
  await router.isReady()

  const wrapper = mount(ProjectPrinciplesTab, {
    props: { project: { id: PROJECT_ID, title: 'Vega' } },
    global: { plugins: [router] }
  })
  await flushPromises()
  return wrapper
}

describe('ProjectPrinciplesTab', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    streamListeners.length = 0
  })

  it('adopts a whole set, locks its individual checkboxes, and can leave the set', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rustSet])
    vi.mocked(api.fetchProjectPrinciples).mockResolvedValue(emptyChoice)
    vi.mocked(api.replaceProjectPrinciplesAdoption)
      .mockResolvedValueOnce(adoptedChoice)
      .mockResolvedValueOnce(emptyChoice)

    const wrapper = await mountTab()

    await wrapper.get(`[data-testid="adopt-set-${SET_ID}"]`).trigger('click')
    await flushPromises()

    expect(api.replaceProjectPrinciplesAdoption).toHaveBeenCalledWith(PROJECT_ID, {
      setIds: [SET_ID],
      principleIds: [],
      leftOutIds: []
    })
    expect(wrapper.get(`[data-testid="adopt-set-${SET_ID}"]`).attributes('aria-checked')).toBe('true')
    const p1Checkbox = wrapper.get(`[data-testid="pick-principle-${P1_ID}"] input`).element as HTMLInputElement
    expect(p1Checkbox.checked).toBe(true)
    expect(p1Checkbox.disabled).toBe(true)
    expect(wrapper.get('[data-testid="project-principles-summary"]').text()).toContain('28 characters')

    await wrapper.get(`[data-testid="adopt-set-${SET_ID}"]`).trigger('click')
    await flushPromises()

    expect(api.replaceProjectPrinciplesAdoption).toHaveBeenLastCalledWith(PROJECT_ID, {
      setIds: [],
      principleIds: [],
      leftOutIds: []
    })
    expect(wrapper.get(`[data-testid="adopt-set-${SET_ID}"]`).attributes('aria-checked')).toBe('false')
  })

  it('picks a single principle from an unadopted set', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rustSet])
    vi.mocked(api.fetchProjectPrinciples).mockResolvedValue(emptyChoice)
    vi.mocked(api.replaceProjectPrinciplesAdoption).mockResolvedValue(pickedChoice)

    const wrapper = await mountTab()
    await wrapper.get(`[data-testid="choice-expand-${SET_ID}"]`).trigger('click')
    await wrapper.get(`[data-testid="pick-principle-${P1_ID}"] input`).setValue(true)
    await flushPromises()

    expect(api.replaceProjectPrinciplesAdoption).toHaveBeenCalledWith(PROJECT_ID, {
      setIds: [],
      principleIds: [P1_ID],
      leftOutIds: []
    })
    expect(wrapper.get('[data-testid="project-principles-summary"]').text()).toContain('1 principle, 14 characters')
  })

  it('adds an own principle to the project', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rustSet])
    const withOwn: ProjectPrinciples = {
      setIds: [],
      principleIds: [],
      leftOutIds: [],
      groups: [
        {
          origin: { kind: 'PROJECT' },
          principles: [{ id: OWN_ID, topicId: TOPIC_ID, topic: 'Modules', title: 'Telemetry channels', bodyMarkdown: 'Use kebab-case.' }]
        }
      ],
      totalCharacters: 15
    }
    vi.mocked(api.fetchProjectPrinciples)
      .mockResolvedValueOnce(emptyChoice)
      .mockResolvedValueOnce(withOwn)

    const created: PrincipleRecord = {
      id: OWN_ID,
      setId: null,
      projectId: PROJECT_ID,
      topicId: TOPIC_ID,
      title: 'Telemetry channels',
      bodyMarkdown: 'Use kebab-case.',
      updatedAt: '2026-12-23T12:00:00Z'
    }
    vi.mocked(api.createProjectPrinciple).mockResolvedValue(created)

    const wrapper = await mountTab()
    await wrapper.get('[data-testid="project-new-own-principle"]').trigger('click')
    await wrapper.get('[data-testid="own-title-input"]').setValue('Telemetry channels')
    await wrapper.get('[data-testid="md-write"]').setValue('Use kebab-case.')
    await wrapper.get('[data-testid="own-save"]').trigger('click')
    await flushPromises()

    expect(api.createProjectPrinciple).toHaveBeenCalledWith(PROJECT_ID, {
      title: 'Telemetry channels',
      bodyMarkdown: 'Use kebab-case.'
    })
    expect(wrapper.get('[data-testid="project-principles-summary"]').text()).toContain('1 principle, 15 characters')
    expect(wrapper.find(`[data-testid="own-principle-rail-${OWN_ID}"]`).exists()).toBe(true)
  })

  it('returns the switch to the saved choice when saving adoption is refused', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rustSet])
    vi.mocked(api.fetchProjectPrinciples).mockResolvedValue(emptyChoice)
    vi.mocked(api.replaceProjectPrinciplesAdoption).mockRejectedValue(new Error('Set not found'))

    const wrapper = await mountTab()
    const toast = useToastStore()

    await wrapper.get(`[data-testid="adopt-set-${SET_ID}"]`).trigger('click')
    await flushPromises()

    expect(wrapper.get(`[data-testid="adopt-set-${SET_ID}"]`).attributes('aria-checked')).toBe('false')
    expect(toast.toasts.some((item) => item.message.includes('Set not found'))).toBe(true)
  })

  it('re-reads project principles on matching or library-wide stream frames', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([rustSet])
    vi.mocked(api.fetchProjectPrinciples).mockResolvedValue(emptyChoice)

    await mountTab()
    expect(api.fetchProjectPrinciples).toHaveBeenCalledTimes(1)

    streamListeners.forEach((cb) => cb({ projectId: null }))
    await flushPromises()
    expect(api.fetchProjectPrinciples).toHaveBeenCalledTimes(2)

    streamListeners.forEach((cb) => cb({ projectId: PROJECT_ID }))
    await flushPromises()
    expect(api.fetchProjectPrinciples).toHaveBeenCalledTimes(3)
  })
})
