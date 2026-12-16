import type { StepLink, StepVisit, TaskStep } from '@/features/steps/model/task-step'
import { groupBySession, type StepSession } from '@/features/steps/lib/step-sessions'
import type { StepLinkId, TaskStepId } from '@/model/branded'

/** One move of the flow, in order: the step it entered, the route it left by and what it reported. */
export interface FlowMove {
  readonly ordinal: number
  readonly step: TaskStep
  readonly outcome: string | null
  readonly report: string | null
  readonly open: boolean
}

/**
 * A checklist read as a flow: where the work stands, how it got there and which routes it has
 * walked. Derived from the steps alone, so a stream event redraws it with no request.
 */
export interface StepFlow {
  readonly isFlow: boolean
  readonly steps: readonly TaskStep[]
  readonly currentId: TaskStepId | null
  /**
   * The step the work stands on: the current one on a routed flow; on a checklist, the running step,
   * or the first open one when none runs. Read from the steps' states alone.
   */
  readonly activeId: TaskStepId | null
  /** Where the flow begins: the first step on the checklist, the one Start leads to. */
  readonly entryId: TaskStepId | null
  /** The work has left its last step and nothing is current: it reached the end. */
  readonly finished: boolean
  /** The step the work left last when the flow has ended, which the route into End is drawn from. */
  readonly endedFromId: TaskStepId | null
  readonly trail: readonly FlowMove[]
  /** Routes the work has left by at least once. */
  readonly walked: ReadonlySet<StepLinkId>
  /** How many times each route sent the work back to an earlier step it had already entered. */
  readonly laps: ReadonlyMap<StepLinkId, number>
  /** The laps of every route together: how often the flow went back. */
  readonly returns: number
  /** The route the last move came in by, or the one that ended the flow: the one a live view animates. */
  readonly lastRouteId: StepLinkId | null
  /** The sessions the checklist runs in, in order, with each session's provider and started state. */
  readonly sessions: readonly StepSession[]
  /** How many sessions the checklist runs in; markers are drawn only when there is more than one. */
  readonly sessionCount: number
  /** The session each step runs in, numbered from 1. */
  readonly sessionOf: ReadonlyMap<TaskStepId, number>
  /** The steps that open a new session: never the first step, whose session opens silently. */
  readonly sessionOpeners: ReadonlySet<TaskStepId>
}

/** Whether a route stays inside one session, crosses into another, or belongs to neither. */
export type RouteSessionRelation = 'within' | 'crosses' | 'none'

export function readFlow(all: readonly TaskStep[]): StepFlow {
  const steps = all.filter((step) => step.state !== 'DRAFT')
  const trail = movesOf(steps)
  const current = trail.find((move) => move.open)?.step ?? null
  const laps = lapsOf(steps, trail)
  const isFlow = steps.some((step) => step.links.length > 0)
  return {
    ...sessionFacts(steps),
    isFlow,
    steps,
    currentId: current?.id ?? null,
    activeId: isFlow ? (current?.id ?? null) : (sequenceActiveStep(steps)?.id ?? null),
    entryId: steps[0]?.id ?? null,
    finished: trail.length > 0 && current === null,
    endedFromId: current === null ? (trail[trail.length - 1]?.step.id ?? null) : null,
    trail,
    walked: walkedRoutes(trail),
    laps,
    returns: [...laps.values()].reduce((sum, count) => sum + count, 0),
    lastRouteId: lastRoute(trail)
  }
}

function sequenceActiveStep(steps: readonly TaskStep[]): TaskStep | undefined {
  return steps.find((step) => step.state === 'RUNNING') ?? steps.find((step) => step.state === 'OPEN')
}

/** Where each route of `step` leads: the step, or null for the end of the flow or a step that is gone. */
export function routeTargets(
  step: TaskStep,
  steps: readonly TaskStep[]
): ReadonlyArray<{ link: StepLink; target: TaskStep | null }> {
  return step.links.map((link) => ({
    link,
    target: steps.find((candidate) => candidate.id === link.toStepId) ?? null
  }))
}

/** One route out of a step and whether the work has actually left the step by it. */
export interface RouteOption {
  readonly link: StepLink
  readonly target: TaskStep | null
  readonly taken: boolean
}

/** The routes out of `step`; `taken` comes from its visits, never from the route being configured. */
export function routeOptions(step: TaskStep, steps: readonly TaskStep[]): RouteOption[] {
  return routeTargets(step, steps).map(({ link, target }) => ({
    link,
    target,
    taken: step.visits.some((visit) => visit.outcome === link.outcome)
  }))
}

/** The step after `step` in checklist order, or null when it is the last. */
export function nextInSequence(step: TaskStep, steps: readonly TaskStep[]): TaskStep | null {
  const ordered = [...steps].sort((a, b) => a.position - b.position)
  return ordered[ordered.findIndex((candidate) => candidate.id === step.id) + 1] ?? null
}

/** One entry of the work into a step: where it came from and, once left, which route it left by. */
export interface VisitEntry {
  readonly visit: StepVisit
  /** The step the work came from; null when the flow began here. */
  readonly cameFrom: TaskStep | null
  readonly open: boolean
  readonly leftBy: string | null
  /** Where the route it left by leads; null for End or a route since removed. */
  readonly leftFor: TaskStep | null
}

/** The visits of `step`, newest first. */
export function visitHistory(step: TaskStep, flow: StepFlow): VisitEntry[] {
  return step.visits
    .map((visit) => {
      const place = flow.trail.findIndex((move) => move.ordinal === visit.ordinal)
      const link = step.links.find((candidate) => candidate.outcome === visit.outcome)
      return {
        visit,
        cameFrom: flow.trail[place - 1]?.step ?? null,
        open: visit.leftAt === null,
        leftBy: visit.outcome,
        leftFor: flow.steps.find((candidate) => candidate.id === link?.toStepId) ?? null
      }
    })
    .reverse()
}

/** Where a route leads, in words: the step's title, or the end of the flow. */
export function routeDestination(link: StepLink, steps: readonly TaskStep[]): string {
  if (link.toStepId === null) return 'end'
  return steps.find((candidate) => candidate.id === link.toStepId)?.title ?? 'a step that is gone'
}

/** Routes arriving at `step`, with the step each one leaves from. */
export function routesInto(
  step: TaskStep,
  steps: readonly TaskStep[]
): ReadonlyArray<{ link: StepLink; source: TaskStep }> {
  return steps.flatMap((source) =>
    source.links.filter((link) => link.toStepId === step.id).map((link) => ({ link, source }))
  )
}

/**
 * How `link` relates to the sessions. A task with one session marks nothing, and neither does a
 * route to the end or one whose steps are gone.
 */
export function routeSessionRelation(link: StepLink, flow: StepFlow): RouteSessionRelation {
  if (flow.sessionCount < 2 || link.toStepId === null) return 'none'
  const from = flow.sessionOf.get(link.fromStepId)
  const to = flow.sessionOf.get(link.toStepId)
  if (from === undefined || to === undefined) return 'none'
  return from === to ? 'within' : 'crosses'
}

function sessionFacts(
  steps: readonly TaskStep[]
): Pick<StepFlow, 'sessions' | 'sessionCount' | 'sessionOf' | 'sessionOpeners'> {
  const sessions = groupBySession(steps)
  const sessionOf = new Map<TaskStepId, number>()
  sessions.forEach((session) => session.steps.forEach((step) => sessionOf.set(step.id, session.number)))
  const sessionOpeners = new Set(sessions.slice(1).map((session) => session.steps[0]!.id))
  return { sessions, sessionCount: sessions.length, sessionOf, sessionOpeners }
}

function movesOf(steps: readonly TaskStep[]): FlowMove[] {
  return steps
    .flatMap((step) =>
      step.visits.map((visit) => ({
        ordinal: visit.ordinal,
        step,
        outcome: visit.outcome,
        report: visit.report,
        open: visit.leftAt === null
      }))
    )
    .sort((a, b) => a.ordinal - b.ordinal)
}

function routeTaken(move: FlowMove): StepLink | null {
  if (move.outcome === null) return null
  return move.step.links.find((link) => link.outcome === move.outcome) ?? null
}

function walkedRoutes(trail: readonly FlowMove[]): Set<StepLinkId> {
  const walked = new Set<StepLinkId>()
  for (const move of trail) {
    const link = routeTaken(move)
    if (link) walked.add(link.id)
  }
  return walked
}

function lapsOf(steps: readonly TaskStep[], trail: readonly FlowMove[]): Map<StepLinkId, number> {
  const laps = new Map<StepLinkId, number>()
  const entered = new Set<TaskStepId>()
  for (const move of trail) {
    entered.add(move.step.id)
    const link = routeTaken(move)
    const target = link?.toStepId ? steps.find((step) => step.id === link.toStepId) : undefined
    if (link && target && target.position <= move.step.position && entered.has(target.id)) {
      laps.set(link.id, (laps.get(link.id) ?? 0) + 1)
    }
  }
  return laps
}

/**
 * The route into the step the flow stands on, when the move before it was left by one; once the
 * flow has ended, the route the last move left by.
 */
function lastRoute(trail: readonly FlowMove[]): StepLinkId | null {
  const last = trail[trail.length - 1]
  if (last && !last.open) return routeTaken(last)?.id ?? null
  const before = trail[trail.length - 2]
  if (!last || !before) return null
  const link = routeTaken(before)
  return link?.toStepId === last.step.id ? link.id : null
}
