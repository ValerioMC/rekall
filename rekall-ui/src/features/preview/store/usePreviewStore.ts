import { ref } from 'vue'
import { defineStore } from 'pinia'
import { fetchPreviews, stopTaskPreview } from '@/features/preview/api/preview.api'
import type { PreviewSession, PreviewStreamEvent } from '@/features/preview/model/preview'
import type { TaskId } from '@/model/branded'

export const usePreviewStore = defineStore('preview', () => {
  const byTask = ref<Record<TaskId, PreviewSession>>({} as Record<TaskId, PreviewSession>)

  let changes = 0

  function setSession(taskId: TaskId, session: PreviewSession): void {
    changes += 1
    byTask.value = { ...byTask.value, [taskId]: session }
  }

  function removeSession(taskId: TaskId): void {
    changes += 1
    if (!(taskId in byTask.value)) return
    const next = { ...byTask.value }
    delete next[taskId]
    byTask.value = next
  }

  function forTask(taskId: TaskId): PreviewSession | null {
    return byTask.value[taskId] ?? null
  }

  async function loadAll(): Promise<void> {
    let version: number
    let sessions: PreviewSession[]
    do {
      version = changes
      sessions = await fetchPreviews()
    } while (version !== changes)
    byTask.value = Object.fromEntries(sessions.map(session => [session.taskId, session]))
  }

  async function stop(taskId: TaskId): Promise<void> {
    const stopped = forTask(taskId)
    await stopTaskPreview(taskId)
    if (forTask(taskId)?.id === stopped?.id) removeSession(taskId)
  }

  function applyStreamEvent(event: PreviewStreamEvent): void {
    if (event.action === 'stopped' || !event.preview) {
      removeSession(event.taskId)
      return
    }
    setSession(event.taskId, event.preview)
  }

  return { byTask, forTask, loadAll, stop, applyStreamEvent }
})
