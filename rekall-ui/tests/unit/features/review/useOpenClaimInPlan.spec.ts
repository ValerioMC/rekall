import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useOpenClaimInPlan } from '@/features/review/composables/useOpenClaimInPlan'
import { useConsoleStore } from '@/stores/console.store'
import type { ReviewItem } from '@/features/catalog/model/review'
import type { TaskId, TaskStepId } from '@/model/branded'

const push = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))

function item(stepId: string | null): ReviewItem {
  return { key: stepId ?? 't1', taskId: 't1' as TaskId, stepId: stepId as TaskStepId | null, taskTitle: 'Export', stepTitle: null, anchor: 'task:EX-1', claimedAt: null }
}

describe('useOpenClaimInPlan', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    push.mockClear()
  })

  it('opens the plan with the claimed step open', () => {
    const store = useConsoleStore()
    const openStep = vi.spyOn(store, 'openStep')

    useOpenClaimInPlan()(item('s2'))

    expect(openStep).toHaveBeenCalledWith('t1', 's2')
    expect(push).toHaveBeenCalledWith({ name: 'task', params: { id: 't1', tab: 'plan' } })
  })

  it('opens the plan of a task handed in whole without choosing a step', () => {
    const openStep = vi.spyOn(useConsoleStore(), 'openStep')

    useOpenClaimInPlan()(item(null))

    expect(openStep).not.toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith({ name: 'task', params: { id: 't1', tab: 'plan' } })
  })
})
