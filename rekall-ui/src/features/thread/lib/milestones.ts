import type { CommitReference } from '@/features/commits/model/commitReference'
import type { Decision } from '@/features/decisions/model/decision'
import { stepNumberOf, type TaskDeviation } from '@/features/deviations/model/deviation'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { WrapupVersion } from '@/features/wrapup/model/wrapup-version'
import type { MilestoneEntry } from '../model/thread-entry'

export interface MilestoneSources {
  readonly steps: readonly TaskStep[]
  readonly commits: readonly CommitReference[]
  readonly decisions: readonly Decision[]
  readonly deviations: readonly TaskDeviation[]
  readonly wrapup: readonly WrapupVersion[]
}

/** Every milestone Rekall's own records hold for a task; a draft step has none. */
export function milestonesOf(sources: MilestoneSources): MilestoneEntry[] {
  return [
    ...sources.steps.flatMap((step) => stepMilestones(step, sources)),
    ...sources.decisions.flatMap(decisionMilestone),
    ...sources.deviations.map(deviationMilestone),
    ...sources.wrapup.map(wrapupMilestone)
  ]
}

function stepMilestones(step: TaskStep, sources: MilestoneSources): MilestoneEntry[] {
  if (step.state === 'DRAFT') return []
  const stepNumber = stepNumberOf(step, sources.steps)
  const base = { type: 'milestone', stepNumber, pass: step.passes.length + 1, title: step.title } as const
  const milestones: MilestoneEntry[] = []
  if (step.runningAt) {
    milestones.push({ ...base, key: `step-started-${step.id}`, at: step.runningAt, kind: 'stepStarted', detail: null })
  }
  if (step.claimedAt) {
    const detail = commitSubjectOf(step, sources.commits)
    milestones.push({ ...base, key: `step-claimed-${step.id}`, at: step.claimedAt, kind: 'stepClaimed', detail })
  }
  if (step.state === 'DONE' && step.doneAt) {
    milestones.push({ ...base, key: `step-accepted-${step.id}`, at: step.doneAt, kind: 'stepAccepted', detail: null })
  }
  step.passes.forEach((earlier, place) => {
    milestones.push({ ...base, key: `step-sent-back-${step.id}-${place}`, at: earlier.sentBackAt, kind: 'stepSentBack', detail: null, pass: place + 1 })
  })
  return milestones
}

function commitSubjectOf(step: TaskStep, commits: readonly CommitReference[]): string | null {
  const logged = commits
    .filter((commit) => commit.stepId === step.id)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  return logged[0]?.comment ?? null
}

function decisionMilestone(decision: Decision): MilestoneEntry[] {
  if (decision.state !== 'ANSWERED' || !decision.changedAt) return []
  return [
    {
      type: 'milestone',
      key: `decision-${decision.id}`,
      at: decision.changedAt,
      kind: 'decision',
      stepNumber: decision.stepNumber,
      pass: null,
      title: decision.question,
      detail: decision.answer
    }
  ]
}

function deviationMilestone(deviation: TaskDeviation): MilestoneEntry {
  return {
    type: 'milestone',
    key: `deviation-${deviation.id}`,
    at: deviation.createdAt,
    kind: 'deviation',
    stepNumber: deviation.stepNumber,
    pass: null,
    title: deviation.stepTitle ?? `Step ${deviation.stepNumber}`,
    detail: null
  }
}

function wrapupMilestone(version: WrapupVersion): MilestoneEntry {
  return {
    type: 'milestone',
    key: `wrapup-${version.id}`,
    at: version.writtenAt,
    kind: 'wrapup',
    stepNumber: null,
    pass: null,
    title: version.preview,
    detail: null
  }
}
