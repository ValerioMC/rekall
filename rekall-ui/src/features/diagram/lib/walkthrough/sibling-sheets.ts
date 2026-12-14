import { messageKey } from '../scene/sequence-scene'
import type { DiagramExplanation, DiagramSheet } from '@/features/diagram/model/diagram'

/** A sheet opened from the same place in another variant of a chapter: the same call made for another branch. */
export interface SiblingSheet {
  readonly name: string
  readonly sheet: number
}

/** The sheets opened at the same place as `sheetIndex` in every variant of one chapter, in variant order; empty when it has none. */
export function siblingSheets(explanation: DiagramExplanation | null, sheets: readonly DiagramSheet[], sheetIndex: number): SiblingSheet[] {
  for (const chapter of explanation?.chapters ?? []) {
    const words = sheets[chapter.sheet]?.walkthrough?.messages ?? {}
    const opensAt = (number: number) => words[messageKey(number)]?.opens ?? null
    for (const variant of chapter.variants) {
      for (let number = variant.fromMessage; number <= variant.toMessage; number++) {
        if (opensAt(number) !== sheetIndex) continue
        const offset = number - variant.fromMessage
        const siblings = chapter.variants.flatMap((other) => {
          const sheet = opensAt(other.fromMessage + offset)
          return sheet === null ? [] : [{ name: other.name, sheet }]
        })
        if (siblings.length > 1) return siblings
      }
    }
  }
  return []
}
