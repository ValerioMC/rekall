import { tickedCount, useOfSource } from '@/features/principles/lib/project-choice'
import type { PrincipleChoiceInput, PrincipleLanguage, PrincipleSet } from '@/features/principles/model/principles'

export interface ExportLine {
  readonly id: string
  readonly name: string
  readonly under: boolean
  readonly words: string
  readonly count: number
  readonly leftOut: number
}

export function exportLines(
  languages: readonly PrincipleLanguage[],
  choice: PrincipleChoiceInput,
  ownCount: number,
  projectTitle: string
): ExportLine[] {
  const shared = languages.flatMap(({ language, frameworks }) => {
    const languageLine = sourceLine(choice, language, false)
    const frameworkLines = frameworks.map((framework) => sourceLine(choice, framework, languageLine !== null))
    return [languageLine, ...frameworkLines].filter((line) => line !== null)
  })
  if (ownCount === 0) return shared
  return [...shared, { id: 'own', name: `${projectTitle}’s own`, under: false, words: '', count: ownCount, leftOut: 0 }]
}

export function exportedCount(lines: readonly ExportLine[]): number {
  return lines.reduce((sum, line) => sum + line.count, 0)
}

export function leftOutNote(lines: readonly ExportLine[]): string {
  const leftOut = lines.reduce((sum, line) => sum + line.leftOut, 0)
  if (leftOut === 0) return 'No other project is named.'
  const subject = leftOut === 1 ? 'The one left out goes too' : `The ${leftOut} left out go too`
  return `${subject}, marked as left out. No other project is named.`
}

function sourceLine(choice: PrincipleChoiceInput, set: PrincipleSet, under: boolean): ExportLine | null {
  const use = useOfSource(choice, set)
  if (use === 'none') return null
  const held = set.principles.length
  const ticked = tickedCount(choice, set)
  if (use === 'chosen') {
    return { id: set.id, name: set.name, under, words: `chosen, ${ticked} of ${held}`, count: ticked, leftOut: 0 }
  }
  const leftOut = held - ticked
  const words = leftOut === 0 ? 'whole' : `whole, ${leftOut} left out`
  return { id: set.id, name: set.name, under, words, count: held, leftOut }
}
