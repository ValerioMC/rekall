import { ref } from 'vue'
import { defineStore } from 'pinia'
import {
  fetchPreviews,
  fetchTaskPreview,
  startTaskPreview,
  stopTaskPreview
} from '@/features/preview/api/preview.api'
import type { PreviewSession, PreviewStreamEvent } from '@/features/preview/model/preview'
import type { ProjectId, TaskId } from '@/model/branded'

const DEFAULT_TARGET_URL = 'http://localhost:5173'
const TARGET_URL_PREFIX = 'rekall.preview.targetUrl.'

function readStoredTargetUrl(projectId: ProjectId): string {
  try {
    const saved = window.localStorage.getItem(`${TARGET_URL_PREFIX}${projectId}`)?.trim()
    return saved || DEFAULT_TARGET_URL
  } catch {
    return DEFAULT_TARGET_URL
  }
}

function writeStoredTargetUrl(projectId: ProjectId, targetUrl: string): void {
  try {
    window.localStorage.setItem(`${TARGET_URL_PREFIX}${projectId}`, targetUrl)
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

/** Active external-browser live preview sessions, keyed by task id and kept current over SSE. */
export const usePreviewStore = defineStore('preview', () => {
  const byTask = ref<Record<TaskId, PreviewSession>>({} as Record<TaskId, PreviewSession>)

  function setSession(taskId: TaskId, session: PreviewSession): void {
    byTask.value = { ...byTask.value, [taskId]: session }
  }

  function removeSession(taskId: TaskId): void {
    if (!(taskId in byTask.value)) return
    const next = { ...byTask.value }
    delete next[taskId]
    byTask.value = next
  }

  function forTask(taskId: TaskId): PreviewSession | null {
    return byTask.value[taskId] ?? null
  }

  async function loadAll(): Promise<void> {
    const sessions = await fetchPreviews()
    const next = {} as Record<TaskId, PreviewSession>
    for (const session of sessions) {
      next[session.taskId] = session
    }
    byTask.value = next
  }

  async function loadForTask(taskId: TaskId): Promise<PreviewSession | null> {
    const session = await fetchTaskPreview(taskId)
    if (session) setSession(taskId, session)
    else removeSession(taskId)
    return session
  }

  async function start(taskId: TaskId, projectId: ProjectId, targetUrl: string): Promise<PreviewSession> {
    const trimmed = targetUrl.trim()
    const session = await startTaskPreview(taskId, trimmed)
    setSession(taskId, session)
    writeStoredTargetUrl(projectId, trimmed)
    return session
  }

  async function stop(taskId: TaskId): Promise<void> {
    await stopTaskPreview(taskId)
    removeSession(taskId)
  }

  function applyStreamEvent(event: PreviewStreamEvent): void {
    if (event.action === 'stopped' || !event.preview) {
      removeSession(event.taskId)
      return
    }
    setSession(event.taskId, event.preview)
  }

  function lastTargetUrl(projectId: ProjectId): string {
    return readStoredTargetUrl(projectId)
  }

  return {
    byTask,
    forTask,
    loadAll,
    loadForTask,
    start,
    stop,
    applyStreamEvent,
    lastTargetUrl
  }
})
