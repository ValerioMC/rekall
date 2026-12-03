import { describe, expect, it, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import CommitReferenceList from '@/features/commits/components/CommitReferenceList.vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import { useConsoleStore } from '@/stores/console.store'
import type { CommitReference } from '@/features/commits/model/commitReference'
import type { TaskId, TaskStepId } from '@/model/branded'

const push = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))

const taskId = 't1' as TaskId
const stepId = 's1' as TaskStepId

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

function render(references: CommitReference[]) {
  return mount(CommitReferenceList, {
    props: { references },
    global: { stubs: { AppConfirm: true } }
  })
}

describe('CommitReferenceList', () => {
  let pinia: Pinia

  beforeEach(() => {
    push.mockReset()
    pinia = createPinia()
    setActivePinia(pinia)
  })

  it('shows the short hash and the comment, with no diff in the row', () => {
    const wrapper = mount(CommitReferenceList, { props: { references: [reference()] } })

    expect(wrapper.get('[data-testid="commit-reference-hash"]').text()).toBe('abc1234')
    expect(wrapper.text()).toContain('Wire up the button')
    expect(wrapper.find('[data-testid="commit-reference-diff"]').exists()).toBe(false)
  })

  it('opens the commit in the Changes tab when its row is clicked', async () => {
    const wrapper = render([reference({ id: 'c1' })])

    await wrapper.get('[data-testid="commit-reference-open"]').trigger('click')

    expect(wrapper.get('[data-testid="commit-reference-open"]').attributes('aria-label')).toBe('Read commit abc1234 in the Changes tab')
    expect(push).toHaveBeenCalledWith({ name: 'task', params: { id: taskId, tab: 'changes' }, query: { commit: 'c1' } })
  })

  it('shows no repository heading while every commit is from the project folder', () => {
    const wrapper = render([reference({ id: 'c1' }), reference({ id: 'c2' })])

    expect(wrapper.findAll('[data-testid="commit-reference-group"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="commit-reference-repository"]').exists()).toBe(false)
  })

  it('groups the commits by repository, the project folder first, each group with its own rail', () => {
    const wrapper = render([
      reference({ id: 'c1', componentId: 'site-id', componentName: 'Site' }),
      reference({ id: 'c2' }),
      reference({ id: 'c3', componentId: 'site-id', componentName: 'Site' })
    ])

    const groups = wrapper.findAll('[data-testid="commit-reference-group"]')
    expect(groups.map((group) => group.get('[data-testid="commit-reference-repository"]').text())).toEqual([
      expect.stringContaining('Project folder'),
      expect.stringContaining('Site')
    ])
    expect(groups.map((group) => group.findAll('[data-testid="commit-reference-row"]').length)).toEqual([1, 2])
    expect(groups[1]!.findAll('[data-testid="commit-rail-below"]')).toHaveLength(1)
  })

  it('wraps the meta line and truncates a long step title so the context key never sits over the time ago', () => {
    const wrapper = mount(CommitReferenceList, {
      props: { references: [reference({ stepId, stepTitle: 'A step whose title is far longer than the rail can show' })], showStepTag: true }
    })

    expect(wrapper.get('[data-testid="commit-reference-hash"]').element.parentElement?.classList).toContain('flex-wrap')
    expect(wrapper.get('[data-testid="commit-reference-step-tag"]').classes()).toEqual(
      expect.arrayContaining(['shrink', 'truncate', 'max-w-28'])
    )
  })

  it('joins the commits with one rail that starts at the first and ends at the last', () => {
    const wrapper = render([reference({ id: 'c1' }), reference({ id: 'c2' }), reference({ id: 'c3' })])
    const rows = wrapper.findAll('[data-testid="commit-reference-row"]')

    expect(rows.map((row) => row.find('[data-testid="commit-rail-above"]').exists())).toEqual([false, true, true])
    expect(rows.map((row) => row.find('[data-testid="commit-rail-below"]').exists())).toEqual([true, true, false])
  })

  it('draws no rail for a single commit', () => {
    const wrapper = render([reference()])

    expect(wrapper.find('[data-testid="commit-rail-above"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="commit-rail-below"]').exists()).toBe(false)
  })

  it('tags the row with its step, or "task" when it has none, only when asked to', () => {
    const withStep = mount(CommitReferenceList, {
      props: { references: [reference({ stepId, stepTitle: 'Wire the ledger' })], showStepTag: true }
    })
    expect(withStep.get('[data-testid="commit-reference-step-tag"]').text()).toBe('Wire the ledger')

    const withoutTag = mount(CommitReferenceList, { props: { references: [reference()] } })
    expect(withoutTag.find('[data-testid="commit-reference-step-tag"]').exists()).toBe(false)
  })

  it('offers to add a commit to the context, and says so once it is in', () => {
    const off = render([reference()])
    const offToggle = off.get('[data-testid="commit-reference-context-toggle"]')
    expect(offToggle.attributes('aria-label')).toBe('Add this commit to the /rk context')
    expect(offToggle.attributes('aria-pressed')).toBe('false')
    expect(offToggle.text()).toBe('context')

    const on = render([reference({ inContext: true })])
    const onToggle = on.get('[data-testid="commit-reference-context-toggle"]')
    expect(onToggle.attributes('aria-label')).toBe('Remove this commit from the /rk context')
    expect(onToggle.attributes('aria-pressed')).toBe('true')
    expect(onToggle.attributes('data-in-context')).toBe('true')
    expect(onToggle.text()).toBe('context')
  })

  it('chooses the commit for the context through the store', async () => {
    const store = useConsoleStore()
    store.setCommitReferenceInContext = vi.fn().mockResolvedValue(undefined)
    const wrapper = render([reference({ id: 'c1' })])

    await wrapper.get('[data-testid="commit-reference-context-toggle"]').trigger('click')
    await flushPromises()

    expect(store.setCommitReferenceInContext).toHaveBeenCalledWith('c1', true)
  })

  it('unchooses a commit that is already in the context', async () => {
    const store = useConsoleStore()
    store.setCommitReferenceInContext = vi.fn().mockResolvedValue(undefined)
    const wrapper = render([reference({ id: 'c1', inContext: true })])

    await wrapper.get('[data-testid="commit-reference-context-toggle"]').trigger('click')
    await flushPromises()

    expect(store.setCommitReferenceInContext).toHaveBeenCalledWith('c1', false)
  })

  it('asks for confirmation before deleting a commit reference', async () => {
    const wrapper = render([reference()])

    await wrapper.get('[data-testid="commit-reference-delete"]').trigger('click')

    expect(wrapper.findComponent(AppConfirm).exists()).toBe(true)
  })

  it('opens the confirmation on the body, out of the scroller that would clip it', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const wrapper = mount(CommitReferenceList, {
      props: { references: [reference()] },
      global: { stubs: { AppConfirm: true } },
      attachTo: host
    })

    await wrapper.get('[data-testid="commit-reference-delete"]').trigger('click')

    expect(host.querySelector('app-confirm-stub')).toBeNull()
    expect(document.body.querySelector('app-confirm-stub')).not.toBeNull()
    wrapper.unmount()
    host.remove()
  })

  it('deletes the commit reference through the store once confirmed', async () => {
    const store = useConsoleStore()
    store.deleteCommitReference = vi.fn().mockResolvedValue(undefined)
    const wrapper = render([reference({ id: 'c1' })])

    await wrapper.get('[data-testid="commit-reference-delete"]').trigger('click')
    await wrapper.findComponent(AppConfirm).vm.$emit('confirm')
    await flushPromises()

    expect(store.deleteCommitReference).toHaveBeenCalledWith('c1')
    expect(wrapper.findComponent(AppConfirm).exists()).toBe(false)
  })

  it('does not delete anything when the confirmation is cancelled', async () => {
    const store = useConsoleStore()
    store.deleteCommitReference = vi.fn().mockResolvedValue(undefined)
    const wrapper = render([reference()])

    await wrapper.get('[data-testid="commit-reference-delete"]').trigger('click')
    await wrapper.findComponent(AppConfirm).vm.$emit('cancel')

    expect(store.deleteCommitReference).not.toHaveBeenCalled()
    expect(wrapper.findComponent(AppConfirm).exists()).toBe(false)
  })
})
