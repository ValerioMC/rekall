import { tokensOf, type ContextSize } from '@/features/context/model/context'

export interface ContextShare {
  readonly key: string
  readonly characters: number
  readonly label: string
  readonly tokens: number
  readonly percent: number
  readonly reference: boolean
}

const OTHERS_LABEL = 'Others'

/** The heaviest `limit - 1` parts of the context and the rest folded into one, each with its share of the characters. */
export function contextShares(size: ContextSize, limit: number): readonly ContextShare[] {
  const total = size.parts.reduce((sum, part) => sum + part.characters, 0)
  if (total === 0) return []
  const occurrences = new Map<string, number>()
  const rows = size.parts.map((part) => {
    const occurrence = occurrences.get(part.label) ?? 0
    occurrences.set(part.label, occurrence + 1)
    return { ...part, key: JSON.stringify([part.label, occurrence]) }
  })
  rows.sort((left, right) => right.characters - left.characters)
  const shown = rows.length > limit ? rows.slice(0, limit - 1) : rows
  const rest = rows.slice(shown.length)
  if (rest.length) {
    shown.push({ key: 'others', label: OTHERS_LABEL, characters: rest.reduce((sum, part) => sum + part.characters, 0), reference: false })
  }
  return shown.map((row) => ({
    ...row,
    tokens: tokensOf(row.characters),
    percent: (row.characters / total) * 100
  }))
}
