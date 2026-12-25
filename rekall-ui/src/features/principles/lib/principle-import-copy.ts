import { formatCount, formatProjectList } from '@/features/principles/lib/principle-copy'
import {
  countStates,
  type ImportDifference,
  type ImportPlace,
  type StateCounts
} from '@/features/principles/lib/principle-import'
import type { PrincipleImportEntry, PrincipleImportPreview } from '@/features/principles/model/principles'

const NAMES_SHOWN = 3

export interface CreatedNames {
  readonly noun: string
  readonly names: string
}

export function plural(count: number, noun: string): string {
  return `${formatCount(count)} ${count === 1 ? noun : `${noun}s`}`
}

export function useWords(place: ImportPlace, projectTitle: string): string {
  if (place.kind === 'own') return `Only ${projectTitle} follows them`
  if (!place.whole) return `${place.principles.length} chosen`
  const leftOut = place.principles.filter((entry) => entry.leftOut).length
  return leftOut === 0 ? 'Taken whole' : `Taken whole, ${leftOut} left out`
}

export function countWords(entries: readonly PrincipleImportEntry[]): string {
  const counts = countStates(entries)
  return [
    counts.added > 0 ? `${counts.added} new` : '',
    counts.same > 0 ? `${counts.same} the same` : '',
    counts.different > 0 ? `${counts.different} ${counts.different === 1 ? 'differs' : 'differ'}` : ''
  ]
    .filter((words) => words !== '')
    .join(', ')
}

export function stateWords(entry: PrincipleImportEntry): string {
  if (entry.state === 'DIFFERENT') return 'Differs, see above'
  const words = entry.state === 'NEW' ? 'New' : 'The same'
  return entry.leftOut ? `${words}, left out` : words
}

export function differenceWords(differences: readonly ImportDifference[]): string {
  if (differences.every((difference) => difference.textDiffers)) return 'with another text here'
  if (differences.every((difference) => !difference.textDiffers)) return 'under another topic here'
  return 'with another text or topic here'
}

export function differenceHeading(differences: readonly ImportDifference[]): string {
  const verb = differences.length === 1 ? 'has' : 'have'
  const words = differenceWords(differences)
  if (words.startsWith('under')) return `${differences.length} ${differences.length === 1 ? 'is' : 'are'} ${words}`
  return `${differences.length} ${verb} ${words.replace('with ', '')}`
}

export function createdNames(preview: PrincipleImportPreview): CreatedNames[] {
  return [
    createdOf('language', preview.newLanguages),
    createdOf('framework', preview.newFrameworks),
    createdOf('topic', preview.newTopics)
  ].filter((created) => created.names !== '')
}

export function createdPhrase(preview: PrincipleImportPreview): string {
  return formatProjectList(createdNames(preview).map((created) => `the ${created.noun} ${created.names}`))
}

export function planWords(counts: StateCounts, rewrites: number, projectTitle: string, principlesAfter: number): string {
  return `Adds ${formatCount(counts.added)}, rewrites ${formatCount(rewrites)}. ${projectTitle} will follow ${plural(principlesAfter, 'principle')}.`
}

export function rewrittenWords(taken: readonly ImportDifference[]): string {
  if (taken.length === 0) return 'every text that was here stayed'
  const shown = taken.slice(0, NAMES_SHOWN).map(rewrittenName)
  const rest = taken.length - shown.length
  return rest === 0 ? shown.join('; ') : `${shown.join('; ')}; and ${rest} more`
}

export function keptWords(same: number, untaken: number): string {
  if (same + untaken === 0) return 'none of them was here before'
  if (same === 0) return 'they stay as they were here'
  const sameWords = `${formatCount(same)} ${same === 1 ? 'was' : 'were'} the same`
  return untaken === 0 ? sameWords : `${sameWords}, the rest stay as they were here`
}

export function closingWords(leftOut: number, places: readonly ImportPlace[]): string {
  const beyond = places.filter((place) => place.beyondFile > 0)
  const count = beyond.reduce((sum, place) => sum + place.beyondFile, 0)
  const facts = [
    leftOut > 0 ? `${leftOut} ${leftOut === 1 ? 'stays' : 'stay'} left out` : '',
    count > 0
      ? `${count} more that ${formatProjectList(beyond.map((place) => place.name))} already held here ${count === 1 ? 'applies' : 'apply'} too`
      : ''
  ].filter((fact) => fact !== '')
  const lead = facts.length === 0 ? '' : `${facts.join(', and ')}. `
  return `${lead}Sessions load all of them from the next one you open.`
}

function createdOf(noun: string, names: readonly string[]): CreatedNames {
  return { noun: names.length === 1 ? noun : `${noun}s`, names: formatProjectList(names) }
}

function rewrittenName(difference: ImportDifference): string {
  if (difference.otherProjects.length === 0) return difference.title
  return `${difference.title}, for ${formatProjectList(difference.otherProjects)} too`
}
