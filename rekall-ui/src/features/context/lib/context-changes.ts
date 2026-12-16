import type { ContextShare } from '@/features/context/lib/context-shares'

export interface ContextChanges {
  readonly total: boolean
  readonly measures: boolean
  readonly rows: ReadonlyMap<string, 'enter' | 'update'>
}

export function contextChanges(
  previousTotal: number,
  total: number,
  previous: readonly ContextShare[],
  current: readonly ContextShare[]
): ContextChanges {
  const priorByKey = new Map(previous.map((share) => [share.key, share]))
  const rows = new Map<string, 'enter' | 'update'>()
  for (const share of current) {
    const prior = priorByKey.get(share.key)
    if (!prior) rows.set(share.key, 'enter')
    else if (prior.characters !== share.characters || prior.reference !== share.reference) {
      rows.set(share.key, 'update')
    }
  }

  return {
    total: total !== previousTotal,
    measures: current.length !== previous.length || current.some(
      (share, index) => share.key !== previous[index]?.key || share.percent !== previous[index]?.percent
    ),
    rows
  }
}
