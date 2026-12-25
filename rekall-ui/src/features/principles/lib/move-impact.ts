import type { LibraryPrinciple, PrincipleSet, PrincipleUse } from '@/features/principles/model/principles'
import type { ProjectId } from '@/model/branded'

export interface ProjectLine {
  readonly projectId: ProjectId
  readonly projectTitle: string
  readonly why: string
}

export type MoveOutcome = 'keeps' | 'starts' | 'stops'

export interface ImpactLine extends ProjectLine {
  readonly outcome: MoveOutcome
}

function has(uses: readonly PrincipleUse[], use: PrincipleUse): boolean {
  return uses.some((other) => other.projectId === use.projectId)
}

function takesWhole(set: PrincipleSet, use: PrincipleUse): boolean {
  return set.usedBy.some((other) => other.projectId === use.projectId && other.adoptsSet)
}

function line(use: PrincipleUse, why: string): ProjectLine {
  return { projectId: use.projectId, projectTitle: use.projectTitle, why }
}

/** Who a principle filed in `set` reaches; a new one reaches those taking the set whole. */
export function receiversOf(set: PrincipleSet, principle: LibraryPrinciple | null): ProjectLine[] {
  const users = principle ? principle.usedBy : set.usedBy.filter((use) => use.adoptsSet)
  return users
    .filter((use) => !principle || !has(principle.leftOutBy, use))
    .map((use) => line(use, takesWhole(set, use) ? `takes ${set.name} whole` : 'picked it'))
}

export function leftOutLines(set: PrincipleSet, principle: LibraryPrinciple): ProjectLine[] {
  return principle.leftOutBy.map((use) => line(use, `takes ${set.name} whole, leaves it out`))
}

export function moveImpact(principle: LibraryPrinciple, from: PrincipleSet, to: PrincipleSet): ImpactLine[] {
  const current = principle.usedBy.filter((use) => !has(principle.leftOutBy, use))
  const kept = current.map((use): ImpactLine => {
    if (!takesWhole(from, use)) return { ...line(use, 'picks this principle'), outcome: 'keeps' }
    if (takesWhole(to, use)) return { ...line(use, `takes ${from.name} and ${to.name} whole`), outcome: 'keeps' }
    return { ...line(use, `takes ${from.name} whole, not ${to.name}`), outcome: 'stops' }
  })
  const gained = to.usedBy
    .filter((use) => use.adoptsSet && !has(current, use) && !has(principle.leftOutBy, use))
    .map((use): ImpactLine => ({ ...line(use, `takes ${to.name} whole`), outcome: 'starts' }))
  return [...kept, ...gained]
}
