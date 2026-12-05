import type { StepFlow } from '@/features/flow/lib/step-flow'
import type { TaskStepId } from '@/model/branded'

/** The kind of departure from a straight run that the plan bar can light on the canvas. */
export type LoopEmphasis = 'returned' | 'sent-back' | 'deviation' | 'budget'

/** The steps a departure touches, so the canvas can dim the rest. `deviationSteps` are checklist numbers. */
export function litSteps(
  emphasis: LoopEmphasis,
  flow: StepFlow,
  deviationSteps: readonly number[]
): ReadonlySet<TaskStepId> {
  const lit = flow.steps.filter((step, place) => {
    if (emphasis === 'sent-back') return step.passes.length > 0
    if (emphasis === 'deviation') return deviationSteps.includes(place + 1)
    if (emphasis === 'budget') return step.maxVisits !== null && step.visits.length >= step.maxVisits
    return returnedSteps(flow).has(step.id)
  })
  return new Set(lit.map((step) => step.id))
}

/** The steps at either end of a route that sent the work back. */
export function returnedSteps(flow: StepFlow): ReadonlySet<TaskStepId> {
  const ends = new Set<TaskStepId>()
  for (const step of flow.steps) {
    for (const link of step.links) {
      if (!flow.laps.has(link.id) || link.toStepId === null) continue
      ends.add(step.id)
      ends.add(link.toStepId)
    }
  }
  return ends
}
