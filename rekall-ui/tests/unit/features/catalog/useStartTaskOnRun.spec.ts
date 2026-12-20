import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useStartTaskOnRun } from '@/features/catalog/composables/useStartTaskOnRun'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import type { Task } from '@/features/catalog/model/catalog'
import type { TaskStatus } from '@/features/catalog/model/task-status'
import type { TaskId } from '@/model/branded'

const TASK = 't-1' as TaskId

function seed(status: TaskStatus) {
  const store = useConsoleStore()
  store.tasks = [{ id: TASK, status } as Task]
  const setTaskStatus = vi.spyOn(store, 'setTaskStatus').mockResolvedValue()
  return { setTaskStatus }
}

describe('starting a task when Run here opens its session', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('moves a task waiting in To do to In progress', async () => {
    const { setTaskStatus } = seed('TODO')

    await useStartTaskOnRun().startOnRun(TASK)

    expect(setTaskStatus).toHaveBeenCalledWith(TASK, 'IN_PROGRESS')
  })

  it.each<TaskStatus>(['BACKLOG', 'IN_PROGRESS', 'BLOCKED', 'DONE'])('leaves a task in %s as it is', async (status) => {
    const { setTaskStatus } = seed(status)

    await useStartTaskOnRun().startOnRun(TASK)

    expect(setTaskStatus).not.toHaveBeenCalled()
  })

  it('tells a refused status change instead of throwing', async () => {
    const { setTaskStatus } = seed('TODO')
    setTaskStatus.mockRejectedValue(new Error('Server refused'))
    const notifyError = vi.spyOn(useToastStore(), 'notifyError')

    await useStartTaskOnRun().startOnRun(TASK)

    expect(notifyError).toHaveBeenCalledOnce()
  })
})
