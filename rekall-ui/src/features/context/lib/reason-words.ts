import type { PieceReason } from '@/features/context/model/context'

export interface ReasonWords {
  readonly long: string
  readonly short: string
}

type StepReason = Extract<PieceReason, { kind: 'NAMED_BY_STEP' }>

const WORDS: Readonly<Record<Exclude<PieceReason['kind'], 'NAMED_BY_STEP'>, ReasonWords>> = {
  ALWAYS: { long: 'always loads', short: 'always' },
  NAMED_BY_TASK: { long: 'named by the task', short: 'task' },
  AUTO_COMMIT_OFF: { long: 'loads because auto-commit is off', short: 'auto-commit off' },
  NOT_NAMED: { long: 'not named', short: '' }
}

function stepWords({ number, otherSteps }: StepReason): ReasonWords {
  const step = otherSteps ? `step ${number} +${otherSteps}` : `step ${number}`
  return { long: `named by ${step}`, short: step }
}

export function reasonWords(reason: PieceReason): ReasonWords {
  return reason.kind === 'NAMED_BY_STEP' ? stepWords(reason) : WORDS[reason.kind]
}
