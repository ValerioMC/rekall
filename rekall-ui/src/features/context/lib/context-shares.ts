import { tokensOf, type ContextSize, type ContextSizePart } from '@/features/context/model/context'

export interface ContextShare {
  readonly key: string
  readonly characters: number
  readonly label: string
  readonly tokens: number
  readonly percent: number
  readonly reference: boolean
  readonly part: ContextSizePart | null
}

interface KeyedPart extends ContextSizePart {
  readonly key: string
  readonly part: ContextSizePart
}

const OTHERS_LABEL = 'Others'

function keepsItsOwnRow(row: KeyedPart): boolean {
  return row.pieces.length > 0
}

function heaviestRows(rows: readonly KeyedPart[], count: number): KeyedPart[] {
  const pinned = rows.filter(keepsItsOwnRow)
  const others = rows.filter((row) => !keepsItsOwnRow(row)).slice(0, count - pinned.length)
  return rows.filter((row) => pinned.includes(row) || others.includes(row))
}

/** The heaviest `limit - 1` parts of the context, Principles always among them, and the rest folded into one, each with its share of the characters. */
export function contextShares(size: ContextSize, limit: number): readonly ContextShare[] {
  const total = size.parts.reduce((sum, part) => sum + part.characters, 0)
  if (total === 0) return []
  const occurrences = new Map<string, number>()
  const rows = size.parts.map((part) => {
    const occurrence = occurrences.get(part.label) ?? 0
    occurrences.set(part.label, occurrence + 1)
    return { ...part, key: JSON.stringify([part.label, occurrence]), part }
  })
  rows.sort((left, right) => right.characters - left.characters)
  const shown = rows.length > limit ? heaviestRows(rows, limit - 1) : rows
  const rest = rows.filter((row) => !shown.includes(row))
  const listed = shown.map(({ key, label, characters, reference, part }) => ({ key, label, characters, reference, part }))
  const others = { key: 'others', label: OTHERS_LABEL, characters: rest.reduce((sum, row) => sum + row.characters, 0), reference: false, part: null }
  return (rest.length ? [...listed, others] : listed).map((row) => ({
    ...row,
    tokens: tokensOf(row.characters),
    percent: (row.characters / total) * 100
  }))
}
