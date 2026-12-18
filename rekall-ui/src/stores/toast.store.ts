import { defineStore } from 'pinia'
import { ref } from 'vue'
import { ApiError } from '@/api/client'

export type ToastKind = 'success' | 'error'

/** One thing the reader can do from the toast, such as undo what it announces. */
export type ToastAction = Readonly<{ label: string; run: () => void }>

export type Toast = Readonly<{
  id: number
  message: string
  kind: ToastKind
  action: ToastAction | null
  durationMs: number
}>

const DURATION_MS: Readonly<Record<ToastKind, number>> = { success: 3200, error: 7000 }

/** A toast that offers something to do stays long enough to reach for it. */
const ACTION_DURATION_MS = 6000

/** Minimum grace window when resuming a paused toast so it does not vanish mid-click. */
const RESUME_FLOOR_MS = 400

type ToastTimer = {
  timerId: number | null
  remainingMs: number
  startedAt: number | null
}

export const useToastStore = defineStore('toast', () => {
  const toasts = ref<readonly Toast[]>([])
  const timers = new Map<number, ToastTimer>()
  let nextId = 0

  function schedule(id: number, delayMs: number): void {
    const entry: ToastTimer = {
      timerId: window.setTimeout(() => dismiss(id), delayMs),
      remainingMs: delayMs,
      startedAt: Date.now()
    }
    timers.set(id, entry)
  }

  function push(message: string, kind: ToastKind, action: ToastAction | null = null): void {
    const durationMs = action ? ACTION_DURATION_MS : DURATION_MS[kind]
    const toast: Toast = { id: nextId++, message, kind, action, durationMs }
    toasts.value = [...toasts.value, toast]
    schedule(toast.id, durationMs)
  }

  function pause(id: number): void {
    const entry = timers.get(id)
    if (!entry || entry.timerId === null || entry.startedAt === null) return
    window.clearTimeout(entry.timerId)
    const elapsed = Date.now() - entry.startedAt
    entry.timerId = null
    entry.startedAt = null
    entry.remainingMs = Math.max(RESUME_FLOOR_MS, entry.remainingMs - elapsed)
  }

  function resume(id: number): void {
    const entry = timers.get(id)
    if (!entry || entry.timerId !== null) return
    if (!toasts.value.some((toast) => toast.id === id)) {
      timers.delete(id)
      return
    }
    schedule(id, entry.remainingMs)
  }

  function dismiss(id: number): void {
    const entry = timers.get(id)
    if (entry?.timerId !== null && entry?.timerId !== undefined) {
      window.clearTimeout(entry.timerId)
    }
    timers.delete(id)
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }

  function notify(message: string, action?: ToastAction): void {
    push(message, 'success', action ?? null)
  }

  /** Runs the toast's action once and takes the toast down with it. */
  function act(id: number): void {
    const toast = toasts.value.find((candidate) => candidate.id === id)
    if (!toast?.action) return
    dismiss(id)
    toast.action.run()
  }

  function notifyError(error: unknown): void {
    if (error instanceof ApiError) {
      push(error.message, 'error')
      return
    }
    push(error instanceof Error ? error.message : String(error), 'error')
  }

  return { toasts, notify, notifyError, dismiss, act, pause, resume }
})
