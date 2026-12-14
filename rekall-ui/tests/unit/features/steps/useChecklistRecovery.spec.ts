import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { subscribeToFrame } from '@/common/stream/consoleEventStream'
import { startChecklistRecovery } from '@/features/steps/composables/useChecklistRecovery'

class FakeEventSource {
  static instances: FakeEventSource[] = []

  readyState = 0
  closed = false
  private readonly listeners = new Map<string, Array<(event: unknown) => void>>()

  constructor(readonly url: string) {
    FakeEventSource.instances.push(this)
  }

  addEventListener(type: string, listener: (event: unknown) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }

  listenerCount(type: string): number {
    return this.listeners.get(type)?.length ?? 0
  }

  emit(type: string, event: unknown): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event)
  }

  close(): void {
    this.closed = true
  }
}

function serverFrame(type: string, data: string): Event {
  return Object.assign(new Event(type), { data })
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => (resolve = done))
  return { promise, resolve }
}

describe('startChecklistRecovery', () => {
  beforeEach(() => {
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('catches up once at installation when the feed is already open', async () => {
    const reconcile = vi.fn(async () => {})
    const stopOther = subscribeToFrame('pull-request', vi.fn())
    FakeEventSource.instances[0]!.readyState = 1

    const stop = startChecklistRecovery(reconcile, vi.fn())
    await flushPromises()

    expect(reconcile).toHaveBeenCalledTimes(1)
    stop()
    stopOther()
  })

  it('does not read at installation while the feed is still connecting', async () => {
    const reconcile = vi.fn(async () => {})

    const stop = startChecklistRecovery(reconcile, vi.fn())
    await flushPromises()

    expect(reconcile).not.toHaveBeenCalled()
    stop()
  })

  it('reads on the server ready frame and on resync, and not on the browser open event', async () => {
    const reconcile = vi.fn(async () => {})
    const stop = startChecklistRecovery(reconcile, vi.fn())
    const source = FakeEventSource.instances[0]!

    source.emit('open', new Event('open'))
    await flushPromises()
    expect(reconcile).not.toHaveBeenCalled()

    source.emit('open', serverFrame('open', 'ready'))
    await flushPromises()
    expect(reconcile).toHaveBeenCalledTimes(1)

    source.emit('resync', serverFrame('resync', 'steps'))
    await flushPromises()
    expect(reconcile).toHaveBeenCalledTimes(2)

    source.emit('resync', serverFrame('resync', 'something-else'))
    await flushPromises()
    expect(reconcile).toHaveBeenCalledTimes(2)

    stop()
  })

  it('shares the active read among overlapping signals and reads once more after it', async () => {
    const first = deferred()
    const reconcile = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined)
    const stop = startChecklistRecovery(reconcile, vi.fn())
    const source = FakeEventSource.instances[0]!

    source.emit('open', serverFrame('open', 'ready'))
    source.emit('resync', serverFrame('resync', 'steps'))
    source.emit('resync', serverFrame('resync', 'steps'))
    expect(reconcile).toHaveBeenCalledTimes(1)

    first.resolve()
    await flushPromises()

    expect(reconcile).toHaveBeenCalledTimes(2)
    stop()
  })

  it('reports a failed read and recovers on the next signal', async () => {
    const report = vi.fn()
    const reconcile = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
    const stop = startChecklistRecovery(reconcile, report)
    const source = FakeEventSource.instances[0]!

    source.emit('resync', serverFrame('resync', 'steps'))
    await flushPromises()
    source.emit('resync', serverFrame('resync', 'steps'))
    await flushPromises()

    expect(report).toHaveBeenCalledTimes(1)
    expect(reconcile).toHaveBeenCalledTimes(2)
    stop()
  })

  it('leaves no listener behind once stopped', () => {
    const stop = startChecklistRecovery(vi.fn(async () => {}), vi.fn())
    const source = FakeEventSource.instances[0]!
    expect([source.listenerCount('open'), source.listenerCount('resync')]).toEqual([1, 1])

    stop()

    expect(source.closed).toBe(true)
  })
})
