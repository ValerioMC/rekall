import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useToastStore } from '@/stores/toast.store'

describe('toast store', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('auto-dismisses success and error toasts on their respective durations', () => {
    const store = useToastStore()
    store.notify('Saved')
    store.notifyError(new Error('Failed'))

    expect(store.toasts).toHaveLength(2)
    expect(store.toasts[0]?.durationMs).toBe(3200)
    expect(store.toasts[1]?.durationMs).toBe(7000)

    vi.advanceTimersByTime(3200)
    expect(store.toasts.map((t) => t.message)).toEqual(['Failed'])

    vi.advanceTimersByTime(3800)
    expect(store.toasts).toHaveLength(0)
  })

  it('pauses and resumes auto-dismissal with remaining time preserved', () => {
    const store = useToastStore()
    store.notify('Accepted step 2', { label: 'Undo', run: vi.fn() })
    const id = store.toasts[0]!.id

    vi.advanceTimersByTime(2000)
    store.pause(id)

    vi.advanceTimersByTime(10000)
    expect(store.toasts).toHaveLength(1)

    store.resume(id)
    vi.advanceTimersByTime(3900)
    expect(store.toasts).toHaveLength(1)

    vi.advanceTimersByTime(200)
    expect(store.toasts).toHaveLength(0)
  })

  it('runs a toast action once and dismisses the toast', () => {
    const store = useToastStore()
    const run = vi.fn()
    store.notify('Accepted step 2', { label: 'Undo', run })
    const id = store.toasts[0]!.id

    store.act(id)
    expect(run).toHaveBeenCalledOnce()
    expect(store.toasts).toHaveLength(0)
  })
})
