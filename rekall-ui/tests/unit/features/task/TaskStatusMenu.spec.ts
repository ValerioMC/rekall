import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import TaskStatusMenu from '@/features/task/components/TaskStatusMenu.vue'
import { taskRows } from '@/features/task/lib/task-rows'
import { task } from '../project/project-task-fixtures'

let wrapper: VueWrapper | null = null

function reviewRow() {
  const waiting = task('waiting', { reviewActive: true, reviewState: 'CLAIMED' })
  const row = taskRows([waiting], [], () => 0)[0]!
  expect(row.kind).toBe('review')
  return row
}

beforeEach(() => setActivePinia(createPinia()))

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('the task status pill', () => {
  it('is the solid amber key for a task that waits for review when it stands alone', () => {
    wrapper = mount(TaskStatusMenu, { props: { row: reviewRow() } })

    expect(wrapper.get('[data-testid="status-pill"]').attributes('data-tone')).toBe('review')
  })

  it('is the soft amber pill when it repeats down a list, so a column of them is not a column of keys', () => {
    wrapper = mount(TaskStatusMenu, { props: { row: reviewRow(), listed: true } })

    expect(wrapper.get('[data-testid="status-pill"]').attributes('data-tone')).toBe('progress')
  })
})
