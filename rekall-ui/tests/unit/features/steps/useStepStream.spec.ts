import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { useStepStream } from '@/features/steps/composables/useStepStream'
import type { TaskId } from '@/model/branded'

/**
 * The live feed, exercised against a stand-in EventSource: the console opens one connection,
 * turns a `steps` frame into a call to the store, drops a malformed frame, and closes the
 * connection when its scope is torn down.
 */

interface Listener {
  (event: unknown): void
}

class FakeEventSource {
  static instances: FakeEventSource[] = []
  static readonly OPEN = 1
  static readonly CONNECTING = 0

  readyState = FakeEventSource.CONNECTING
  closed = false
  private readonly listeners = new Map<string, Listener[]>()

  constructor(readonly url: string) {
    FakeEventSource.instances.push(this)
  }

  addEventListener(type: string, listener: Listener): void {
    const bucket = this.listeners.get(type) ?? []
    bucket.push(listener)
    this.listeners.set(type, bucket)
  }

  emit(type: string, event: unknown): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event)
  }

  close(): void {
    this.closed = true
  }
}

const step = (over: Record<string, unknown> = {}) => ({
  id: '11111111-1111-1111-1111-111111111111',
  taskId: '22222222-2222-2222-2222-222222222222',
  title: 'Aggregate the rows',
  bodyMarkdown: null,
  state: 'RUNNING',
  done: false,
  runningAt: '2026-09-07T10:00:00Z',
  claimedAt: null,
  doneAt: null,
  position: 0,
  flowX: null,
  flowY: null,
  maxVisits: null,
  startsSession: false,
  sessionProvider: null,
  connectionId: null,
  passes: [],
    links: [],
    visits: [],
  createdAt: '2026-09-07T09:00:00Z',
  updatedAt: '2026-09-07T10:00:00Z',
  ...over
})

describe('useStepStream', () => {
  beforeEach(() => {
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opens one connection and hands a steps frame to the callback', () => {
    const onEvent = vi.fn<(taskId: TaskId, steps: unknown[]) => void>()
    const scope = effectScope()
    scope.run(() => useStepStream(onEvent))

    expect(FakeEventSource.instances).toHaveLength(1)
    expect(FakeEventSource.instances[0]!.url).toContain('/api/steps/stream')

    FakeEventSource.instances[0]!.emit('steps', {
      data: JSON.stringify({ taskId: step().taskId, steps: [step()] })
    })

    expect(onEvent).toHaveBeenCalledTimes(1)
    expect(onEvent.mock.calls[0]![0]).toBe(step().taskId)
    expect((onEvent.mock.calls[0]![1] as unknown[])[0]).toMatchObject({ state: 'RUNNING' })

    scope.stop()
  })

  it('hands a wrapup frame to the third callback', () => {
    const onSteps = vi.fn()
    const onReview = vi.fn()
    const onWrapup = vi.fn<(event: { taskId: string; deleted: boolean }) => void>()
    const scope = effectScope()
    scope.run(() => useStepStream(onSteps, onReview, onWrapup))

    FakeEventSource.instances[0]!.emit('wrapup', {
      data: JSON.stringify({
        taskId: '22222222-2222-2222-2222-222222222222',
        deleted: false,
        wrapup: {
          id: '33333333-3333-3333-3333-333333333333',
          taskId: '22222222-2222-2222-2222-222222222222',
          taskCode: 'report-builder',
          taskTitle: 'Report builder',
          projectLabel: 'vega',
          anchor: 'project:vega task:report-builder',
          bodyMarkdown: '## Stato',
          writtenBy: 'CLAUDE',
          createdAt: '2026-09-07T09:00:00Z',
          updatedAt: '2026-09-07T10:00:00Z'
        }
      })
    })

    expect(onWrapup).toHaveBeenCalledTimes(1)
    expect(onWrapup.mock.calls[0]![0]).toMatchObject({ deleted: false })

    FakeEventSource.instances[0]!.emit('wrapup', {
      data: JSON.stringify({
        taskId: '22222222-2222-2222-2222-222222222222',
        deleted: true,
        wrapup: null
      })
    })

    expect(onWrapup).toHaveBeenCalledTimes(2)
    expect(onWrapup.mock.calls[1]![0]).toMatchObject({ deleted: true })

    scope.stop()
  })

  it('drops a frame that does not parse instead of throwing', () => {
    const onEvent = vi.fn()
    const scope = effectScope()
    scope.run(() => useStepStream(onEvent))

    expect(() =>
      FakeEventSource.instances[0]!.emit('steps', { data: '{ not json' })
    ).not.toThrow()
    FakeEventSource.instances[0]!.emit('steps', { data: JSON.stringify({ taskId: 'x' }) })

    expect(onEvent).not.toHaveBeenCalled()
    scope.stop()
  })

  it('hands a logged commit to the fourth callback, and drops one that does not parse', () => {
    const onCommit = vi.fn()
    const scope = effectScope()
    scope.run(() => useStepStream(vi.fn(), undefined, undefined, onCommit))

    FakeEventSource.instances[0]!.emit('commit-reference', {
      data: JSON.stringify({
        taskId: '22222222-2222-2222-2222-222222222222',
        reference: {
          id: '44444444-4444-4444-4444-444444444444',
          taskId: '22222222-2222-2222-2222-222222222222',
          stepId: '11111111-1111-1111-1111-111111111111',
          stepTitle: 'Aggregate the rows',
          componentId: null,
          componentName: null,
          commitHash: 'a'.repeat(40),
          comment: 'feat: Aggregate the rows',
          inContext: false,
          createdAt: '2026-09-17T09:00:00Z'
        }
      })
    })
    FakeEventSource.instances[0]!.emit('commit-reference', { data: JSON.stringify({ taskId: 'x' }) })

    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit.mock.calls[0]![0]).toMatchObject({
      comment: 'feat: Aggregate the rows',
      stepTitle: 'Aggregate the rows'
    })
    scope.stop()
  })

  it('hands the task of a decision frame to the decision callback, and drops one that does not parse', () => {
    const onDecision = vi.fn()
    const scope = effectScope()
    scope.run(() =>
      useStepStream(vi.fn(), undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, onDecision)
    )

    FakeEventSource.instances[0]!.emit('decision', {
      data: JSON.stringify({ taskId: '22222222-2222-2222-2222-222222222222', key: 'db-password' })
    })
    FakeEventSource.instances[0]!.emit('decision', { data: JSON.stringify({ taskId: 'x' }) })

    expect(onDecision).toHaveBeenCalledTimes(1)
    expect(onDecision).toHaveBeenCalledWith('22222222-2222-2222-2222-222222222222')
    scope.stop()
  })

  it('closes the connection when its scope is disposed', () => {
    const scope = effectScope()
    scope.run(() => useStepStream(vi.fn()))
    const source = FakeEventSource.instances[0]!

    scope.stop()

    expect(source.closed).toBe(true)
  })
  it('hands a run-queue frame to its own callback and drops one that does not parse', () => {
    const onRunQueue = vi.fn()
    const scope = effectScope()
    scope.run(() => useStepStream(vi.fn(), undefined, undefined, undefined, onRunQueue))
    const source = FakeEventSource.instances[0]!

    source.emit('run-queue', {
      data: JSON.stringify({
        state: 'RUNNING',
        startAt: null,
        ceilingPercent: 85,
        skipPermissions: true,
        model: null,
        effort: null,
        sessionKind: 'TERMINAL',
        parallelSessions: 1,
        holdUntil: null,
        holdReason: null,
        items: [],
        updatedAt: '2026-09-23T10:00:00Z'
      })
    })
    source.emit('run-queue', { data: JSON.stringify({ state: 'SIDEWAYS' }) })

    expect(onRunQueue).toHaveBeenCalledTimes(1)
    expect(onRunQueue.mock.calls[0]![0].state).toBe('RUNNING')
    scope.stop()
  })
})
