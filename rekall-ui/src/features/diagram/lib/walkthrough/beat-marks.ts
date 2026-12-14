import { namesBeat } from './step-reference'
import type { WalkthroughBeat } from './walkthrough-beats'
import type { DiagramExplanation } from '@/features/diagram/model/diagram'

/** What a step does for the explanation as a whole: an object it makes or uses, or a rule it enforces. */
export interface BeatMark {
  readonly kind: 'makes' | 'uses' | 'enforces'
  readonly label: string
  /** The rule's text for `enforces`, the object's purpose otherwise. */
  readonly detail: string
}

export function beatMarks(beat: WalkthroughBeat, explanation: DiagramExplanation | null, sheetIndex: number): BeatMark[] {
  if (explanation === null) return []
  return [...objectMarks(beat, explanation, sheetIndex), ...ruleMarks(beat, explanation, sheetIndex)]
}

function objectMarks(beat: WalkthroughBeat, explanation: DiagramExplanation, sheetIndex: number): BeatMark[] {
  return explanation.objects.flatMap((object): BeatMark[] => {
    if (object.createdAt !== null && namesBeat(object.createdAt, beat, sheetIndex)) return [{ kind: 'makes', label: object.name, detail: object.what }]
    if (object.usedAt.some((reference) => namesBeat(reference, beat, sheetIndex))) return [{ kind: 'uses', label: object.name, detail: object.what }]
    return []
  })
}

function ruleMarks(beat: WalkthroughBeat, explanation: DiagramExplanation, sheetIndex: number): BeatMark[] {
  return explanation.invariants.flatMap((rule, index): BeatMark[] =>
    rule.steps.some((reference) => namesBeat(reference, beat, sheetIndex)) ? [{ kind: 'enforces', label: `rule ${index + 1}`, detail: rule.text }] : []
  )
}

/** For a step inside a chapter's branches: whether another branch reads it differently, and the same step in the others. */
export interface VariantNote {
  readonly differs: boolean
  readonly also: readonly string[]
}
