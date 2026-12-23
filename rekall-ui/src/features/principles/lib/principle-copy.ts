import type { LibraryPrinciple, PrincipleSet, PrincipleUse } from '@/features/principles/model/principles'
import type { ProjectId } from '@/model/branded'

const NUMBER_FORMAT = new Intl.NumberFormat('en-US')

export function formatCount(value: number): string {
  return NUMBER_FORMAT.format(value)
}

export function setCharacters(set: PrincipleSet): number {
  return set.principles.reduce((sum, principle) => sum + principle.bodyMarkdown.length, 0)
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

export function setUseDetail(set: PrincipleSet, use: PrincipleUse): string {
  if (use.adoptsSet) return 'Whole set'
  const picked = pickedPrinciplesByProject(set, use.projectId).length
  return `${picked} of ${set.principles.length} picked`
}

export function setDeleteBlast(set: PrincipleSet): string {
  if (set.usedBy.length === 0) return 'No project uses this set.'
  const names = formatProjectList(set.usedBy.map((use) => use.projectTitle))
  const verb = set.usedBy.length === 1 ? 'loses' : 'lose'
  const details = set.usedBy.map((use) => {
    if (use.adoptsSet) return `${use.projectTitle} adopted the whole set`
    const picked = pickedPrinciplesByProject(set, use.projectId)
    if (picked.length === 0) return `${use.projectTitle} picked from it`
    return `${use.projectTitle} picked ${formatProjectList(picked.map((principle) => principle.title))}`
  })
  return `${names} ${verb} them from their next session. ${details.join('; ')}.`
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
