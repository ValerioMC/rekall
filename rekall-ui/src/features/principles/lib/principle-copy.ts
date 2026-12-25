import type { LibraryPrinciple, PrincipleSet, PrincipleUse } from '@/features/principles/model/principles'
import type { ProjectId } from '@/model/branded'

const NUMBER_FORMAT = new Intl.NumberFormat('en-US')

export function formatCount(value: number): string {
  return NUMBER_FORMAT.format(value)
}

export function formatProjectList(names: readonly string[]): string {
  if (names.length === 0) return ''
  if (names.length === 1) return names[0] ?? ''
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

export function pickedPrinciplesByProject(set: PrincipleSet, projectId: ProjectId): readonly LibraryPrinciple[] {
  return set.principles.filter((principle) =>
    principle.usedBy.some((use) => use.projectId === projectId && !use.adoptsSet)
  )
}

export interface DeletionLine {
  readonly projectId: ProjectId
  readonly projectTitle: string
  readonly why: string
  readonly loses: string
}

function lostBy(set: PrincipleSet, use: PrincipleUse): number {
  if (!use.adoptsSet) return pickedPrinciplesByProject(set, use.projectId).length
  return set.principles.filter((principle) => !principle.leftOutBy.some((other) => other.projectId === use.projectId))
    .length
}

export function setDeletionLines(set: PrincipleSet): DeletionLine[] {
  return set.usedBy.map((use) => {
    const lost = lostBy(set, use)
    return {
      projectId: use.projectId,
      projectTitle: use.projectTitle,
      why: use.adoptsSet ? `takes ${set.name} whole` : 'picks from it',
      loses: `loses ${lost} ${lost === 1 ? 'principle' : 'principles'}`
    }
  })
}

export function setDeleteBlast(set: PrincipleSet): string {
  if (set.usedBy.length === 0) return 'No project uses it.'
  const names = formatProjectList(set.usedBy.map((use) => use.projectTitle))
  return set.usedBy.length === 1
    ? `${names} loses them from its next session.`
    : `${names} lose them from their next session.`
}

export function principleDeleteBlast(principle: LibraryPrinciple): string {
  if (principle.usedBy.length === 0) return 'No project uses this principle.'
  const names = formatProjectList(principle.usedBy.map((use) => use.projectTitle))
  const verb = principle.usedBy.length === 1 ? 'loses' : 'lose'
  const details = principle.usedBy.map((use) =>
    use.adoptsSet ? `${use.projectTitle} adopts the set` : `${use.projectTitle} picked this principle`
  )
  return `${names} ${verb} it from their next session. ${details.join('; ')}.`
}

export function principleSaveNotice(usedBy: readonly PrincipleUse[]): string | null {
  if (usedBy.length === 0) return null
  const names = formatProjectList(usedBy.map((use) => use.projectTitle))
  const verb = usedBy.length === 1 ? 'receives' : 'receive'
  return `${names} ${verb} the new text from their next session.`
}

/** First meaningful plain-text line of a principle's markdown body, for table rows. */
export function excerptOf(markdown: string): string {
  for (const rawLine of markdown.split('\n')) {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('```')) continue
    return trimmed
      .replace(/^[-*+]\s+/, '')
      .replace(/^\d+\.\s+/, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_`~]/g, '')
      .trim()
  }
  return ''
}
