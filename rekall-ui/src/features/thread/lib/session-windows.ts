import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { SessionKind, Terminal } from '@/features/claude/model/terminal'
import { stepNumberOf } from '@/features/deviations/model/deviation'
import { groupBySession } from '@/features/steps/lib/step-sessions'
import type { TaskStep } from '@/features/steps/model/task-step'

/** The span of the thread one session of the task worked, from the step that opened it. */
export interface SessionWindow {
  readonly ordinal: number
  /** Null on the first session, which starts with the thread. */
  readonly startsAtMs: number | null
  readonly openerStepNumber: number | null
  readonly openedAt: string | null
  readonly provider: SessionProvider | null
  readonly kind: SessionKind | null
  readonly openerKey: string
}

/**
 * The sessions the checklist cut, each matched with the console's session list. Sessions are not
 * stored, so the list holds only the latest ones: they match the latest windows, the others stay unknown.
 */
export function sessionWindows(steps: readonly TaskStep[], sessions: readonly Terminal[]): SessionWindow[] {
  const checklist = steps.filter((step) => step.state !== 'DRAFT')
  const groups = groupBySession(checklist).filter((group, place) => place === 0 || group.steps[0]!.runningAt !== null)
  const worked = sessions
    .filter((session) => session.mode === 'WORK')
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
  const firstMatched = worked.length - groups.length
  return groups.map((group, place) => {
    const opener = group.steps[0]!
    const session = worked[firstMatched + place] ?? null
    return {
      ordinal: group.number,
      startsAtMs: place === 0 ? null : Date.parse(opener.runningAt!),
      openerStepNumber: stepNumberOf(opener, checklist),
      openedAt: opener.runningAt,
      provider: session?.provider ?? group.provider,
      kind: session?.kind ?? null,
      openerKey: opener.id
    }
  })
}

/** The window a moment falls in: the last one that had started by then. */
export function windowAt(windows: readonly SessionWindow[], atMs: number): SessionWindow | null {
  const started = windows.filter((window) => window.startsAtMs === null || window.startsAtMs <= atMs)
  return started[started.length - 1] ?? null
}
