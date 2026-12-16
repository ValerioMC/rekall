import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import TaskGeneratedOutput from '@/features/tokens/components/TaskGeneratedOutput.vue'
import { useTokenUsageStore } from '@/features/tokens/store/tokenUsage.store'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskId } from '@/model/branded'

const task = { id: 'task-1', projectId: 'project-1' } as Task

describe('TaskGeneratedOutput', () => {
  it('shows only output in the summary, opens the compact history and returns focus on Escape', async () => {
    setActivePinia(createPinia())
    const store = useTokenUsageStore()
    store.tallies = [{
      taskId: task.id, stepId: null, provider: 'CODEX', outputTokens: 2800,
      inputTokens: 12000, cacheReadTokens: 95000, cacheCreationTokens: 1200
    }]
    const wrapper = mount(TaskGeneratedOutput, { props: { task }, attachTo: document.body })
    expect(wrapper.get('[data-testid="generated-output-count"]').text()).toBe('2.8k')
    expect(wrapper.find('[data-testid="token-trend-panel"]').exists()).toBe(false)

    wrapper.get('details').element.open = true
    await wrapper.get('details').trigger('toggle')
    expect(wrapper.get('[data-testid="token-trend-panel"]').text()).toContain('Cumulative output')
    await wrapper.get('[data-testid="token-trend-range-90d"]').trigger('click')
    expect(wrapper.get('[data-testid="token-trend-range-90d"]').attributes('aria-pressed')).toBe('true')

    await wrapper.get('details').trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('[data-testid="token-trend-panel"]').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('summary').element)
    wrapper.unmount()
  })

  it('keeps estimated usage independent of absent session output when the task changes', async () => {
    setActivePinia(createPinia())
    const store = useTokenUsageStore()
    store.tallies = [{
      taskId: task.id, stepId: null, provider: 'CODEX', outputTokens: 2800,
      inputTokens: 12000, cacheReadTokens: 95000, cacheCreationTokens: 1200
    }]
    const wrapper = mount(TaskGeneratedOutput, { props: { task } })

    await wrapper.setProps({ task: { ...task, id: 'other-task' as TaskId } })
    expect(wrapper.get('[data-testid="generated-output-count"]').text()).toContain('No token usage reported')
    wrapper.unmount()
  })
})
