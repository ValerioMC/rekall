import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import StepEvidence from '@/features/steps/components/StepEvidence.vue'
import { useConsoleStore } from '@/stores/console.store'
import { useTokenUsageStore } from '@/features/tokens/store/tokenUsage.store'
import type { CommitReference } from '@/features/commits/model/commitReference'
import type { TaskStep, TaskStepState } from '@/features/steps/model/task-step'
import type { ProviderTokenTally } from '@/features/tokens/model/token-usage'
import type { TaskId, TaskStepId } from '@/model/branded'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const claudeTokens: ProviderTokenTally = {
  provider: 'CLAUDE',
  totals: { generated: 22900, input: 0, cacheWrite: 0, cacheRead: 0 }
}

const commit: CommitReference = {
  id: 'c1',
  taskId: 't1' as TaskId,
  stepId: 's1' as TaskStepId,
  stepTitle: 'Store the provider',
  componentId: null,
  componentName: null,
  commitHash: 'a67d7a7def',
  comment: "feat: store a session's provider",
  inContext: false,
  createdAt: '2026-09-14T10:00:00Z'
}

function step(state: TaskStepState): TaskStep {
  return { id: 's1' as TaskStepId, taskId: 't1' as TaskId, state } as TaskStep
}

function render(options: { state: TaskStepState; providers: ProviderTokenTally[]; commits: CommitReference[] }) {
  const store = useConsoleStore()
  store.stepCommitReferences = vi.fn().mockReturnValue(options.commits)
  useTokenUsageStore().providersOfStep = vi.fn().mockReturnValue(options.providers)
  return mount(StepEvidence, {
    props: { step: step(options.state) },
    global: { stubs: { StepCheckResults: true, CommitReferenceList: true } }
  })
}

describe('StepEvidence', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('puts tokens and commits side by side in one band when a step has both', () => {
    const wrapper = render({ state: 'CLAIMED', providers: [claudeTokens], commits: [commit] })

    expect(wrapper.findAll('[data-testid="step-evidence-band"]')).toHaveLength(1)
    expect(wrapper.find('[aria-label="Step token usage"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="step-commits"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="step-commits"]').text()).toContain('1')
  })

  it('shows only the tokens when nothing was committed against the step', () => {
    const wrapper = render({ state: 'CLAIMED', providers: [claudeTokens], commits: [] })

    expect(wrapper.find('[aria-label="Step token usage"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="step-commits"]').exists()).toBe(false)
  })

  it('shows only the commits when no tokens were reported on an open step', () => {
    const wrapper = render({ state: 'OPEN', providers: [], commits: [commit] })

    expect(wrapper.find('[aria-label="Step token usage"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="step-commits"]').exists()).toBe(true)
  })

  it('draws no band for an open step with neither tokens nor commits', () => {
    const wrapper = render({ state: 'OPEN', providers: [], commits: [] })

    expect(wrapper.find('[data-testid="step-evidence-band"]').exists()).toBe(false)
  })
})
