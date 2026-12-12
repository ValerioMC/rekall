import type { SessionProvider } from '@/features/claude/model/session-provider'
import { groupBySession, sessionNote } from '@/features/steps/lib/step-sessions'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskStepId } from '@/model/branded'
import type { SessionWindow } from './session-windows'

export interface PlanRailStep {
  readonly id: TaskStepId
  readonly number: number
  readonly title: string
  readonly state: TaskStep['state']
}

export interface PlanRailGroup {
  readonly ordinal: number
  readonly provider: SessionProvider | null
  readonly note: string
  readonly live: boolean
  readonly steps: readonly PlanRailStep[]
}

/** Where the plan stands, in a line: the step the work is at and what waits for the person. */
export interface PlanPosition {
  readonly stepNumber: number | null
  readonly total: number
  readonly sessionOrdinal: number | null
  readonly provider: SessionProvider | null
  readonly done: number
  readonly claimed: number
}

/** The checklist grouped by the session that works it; the live one is the group holding the running step. */
export function planRailGroups(steps: readonly TaskStep[], windows: readonly SessionWindow[], chatLive: boolean): PlanRailGroup[] {
  const checklist = steps.filter((step) => step.state !== 'DRAFT')
  return groupBySession(checklist).map((group) => ({
    ordinal: group.number,
    provider: windows.find((window) => window.ordinal === group.number)?.provider ?? group.provider,
    note: sessionNote(group.steps),
    live: chatLive && group.steps.some((step) => step.state === 'RUNNING'),
    steps: group.steps.map((step) => ({
      id: step.id,
      number: checklist.indexOf(step) + 1,
      title: step.title,
      state: step.state
    }))
  }))
}

export function planPosition(steps: readonly TaskStep[], groups: readonly PlanRailGroup[]): PlanPosition {
  const checklist = steps.filter((step) => step.state !== 'DRAFT')
  const here = checklist.find((step) => step.state === 'RUNNING') ?? checklist.find((step) => step.state === 'OPEN') ?? null
  const group = groups.find((candidate) => candidate.steps.some((step) => step.id === here?.id)) ?? null
  return {
    stepNumber: here ? checklist.indexOf(here) + 1 : null,
    total: checklist.length,
    sessionOrdinal: group?.ordinal ?? null,
    provider: group?.provider ?? null,
    done: checklist.filter((step) => step.state === 'DONE').length,
    claimed: checklist.filter((step) => step.state === 'CLAIMED').length
  }
}
