import { describe, expect, it, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { mount } from '@vue/test-utils'
import CommitReferenceRail from '@/features/commits/components/CommitReferenceRail.vue'
import type { CommitReference } from '@/features/commits/model/commitReference'
import type { TaskId } from '@/model/branded'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const taskId = 't1' as TaskId

function reference(overrides: Partial<CommitReference> = {}): CommitReference {
  return {
    id: 'c1',
    taskId,
    stepId: null,
    stepTitle: null,
    componentId: null,
    componentName: null,
    commitHash: 'abc1234def',
    comment: 'Wire up the button',
    inContext: false,
    createdAt: '2026-09-14T10:00:00Z',
    ...overrides
  }
}

function manyReferences(count: number): CommitReference[] {
  return Array.from({ length: count }, (_, index) =>
    reference({ id: `c${index}`, commitHash: `${index}`.padStart(7, '0'), comment: `Commit ${index}` })
  )
}

describe('CommitReferenceRail', () => {
  let pinia: Pinia

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it('starts collapsed, showing only the latest commit and the total count', () => {
    const wrapper = mount(CommitReferenceRail, { props: { references: manyReferences(9) } })

    expect(wrapper.get('[data-testid="commit-rail-toggle"]').attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('[data-testid="commit-rail-latest"]').text()).toContain('Commit 0')
    expect(wrapper.text()).toContain('9 commits')
  })

  it('caps the node stack and reports the rest as an overflow count', () => {
    const wrapper = mount(CommitReferenceRail, { props: { references: manyReferences(9) } })

    expect(wrapper.text()).toContain('+3')
  })

  it('does not show an overflow count when every commit fits the stack', () => {
    const wrapper = mount(CommitReferenceRail, { props: { references: manyReferences(3) } })

    expect(wrapper.text()).not.toContain('+0')
  })

  it('expands the full commit list on toggle, however many commits there are', async () => {
    const wrapper = mount(CommitReferenceRail, { props: { references: manyReferences(9) } })

    await wrapper.get('[data-testid="commit-rail-toggle"]').trigger('click')

    expect(wrapper.get('[data-testid="commit-rail-toggle"]').attributes('aria-expanded')).toBe('true')
    expect(wrapper.findAll('[data-testid="commit-reference-row"]')).toHaveLength(9)
  })

  it('grows the expanded list inside the sidebar, with no scroll area of its own', async () => {
    const wrapper = mount(CommitReferenceRail, { props: { references: manyReferences(20) } })

    await wrapper.get('[data-testid="commit-rail-toggle"]').trigger('click')

    const panel = wrapper.get('[data-testid="commit-rail-panel"]')
    expect(panel.html()).not.toContain('overflow-y-auto')
    expect(panel.html()).not.toContain('max-h-')
  })

  it('shows the message of every commit in the expanded list', async () => {
    const wrapper = mount(CommitReferenceRail, { props: { references: manyReferences(3) } })

    await wrapper.get('[data-testid="commit-rail-toggle"]').trigger('click')

    const messages = wrapper.findAll('[data-testid="commit-reference-message"]').map((message) => message.text())
    expect(messages).toEqual(['Commit 0', 'Commit 1', 'Commit 2'])
  })

  it('groups the expanded list by repository when the commits come from two', async () => {
    const wrapper = mount(CommitReferenceRail, {
      props: {
        references: [
          reference({ id: 'c1' }),
          reference({ id: 'c2', componentId: 'site-id', componentName: 'astro-starter' }),
          reference({ id: 'c3', componentId: 'site-id', componentName: 'astro-starter' })
        ]
      }
    })

    await wrapper.get('[data-testid="commit-rail-toggle"]').trigger('click')

    const headings = wrapper.findAll('[data-testid="commit-reference-repository"]')
    expect(headings).toHaveLength(2)
    expect(headings[1]!.text()).toContain('astro-starter')
  })

  it('collapses back to the compact row on a second toggle', async () => {
    const wrapper = mount(CommitReferenceRail, { props: { references: manyReferences(3) } })
    const toggle = wrapper.get('[data-testid="commit-rail-toggle"]')

    await toggle.trigger('click')
    await toggle.trigger('click')

    expect(toggle.attributes('aria-expanded')).toBe('false')
  })

  it('fills the nodes of the commits that travel with /rk and counts them', () => {
    const wrapper = mount(CommitReferenceRail, {
      props: { references: [reference({ id: 'c1', inContext: true }), reference({ id: 'c2' })] }
    })

    const nodes = wrapper.findAll('[data-testid="commit-rail-node"]')
    expect(nodes.map((node) => node.attributes('data-in-context'))).toEqual(['true', 'false'])
    expect(wrapper.get('[data-testid="commit-rail-context-count"]').text()).toBe('1 in context')
  })

  it('says nothing about the context when no commit has been chosen', () => {
    const wrapper = mount(CommitReferenceRail, { props: { references: manyReferences(3) } })

    expect(wrapper.find('[data-testid="commit-rail-context-count"]').exists()).toBe(false)
    const header = wrapper.get('[data-testid="commit-rail-toggle"]').text()
    expect(header).toContain('3 commits')
    expect(header).not.toContain(',')
  })
})
