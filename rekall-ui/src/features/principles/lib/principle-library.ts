import type {
  PlaceKind,
  PrincipleLanguage,
  PrincipleSet,
  PrincipleTopic,
  PrincipleUse
} from '@/features/principles/model/principles'
import type { PrincipleId, PrincipleSetId, ProjectId } from '@/model/branded'

export interface TopicCoverage {
  readonly topic: PrincipleTopic
  readonly count: number
}

export interface UseMark {
  readonly projectId: ProjectId
  readonly projectTitle: string
  readonly detail: string
}

export interface LibraryTotals {
  readonly principles: number
  readonly languages: number
  readonly frameworks: number
}

function byName(first: PrincipleSet, second: PrincipleSet): number {
  return first.name.localeCompare(second.name, undefined, { sensitivity: 'base' })
}

function generalThenByName(first: PrincipleSet, second: PrincipleSet): number {
  return Number(second.general) - Number(first.general) || byName(first, second)
}

export function kindOf(set: PrincipleSet): PlaceKind {
  if (set.general) return 'general'
  return set.parentId ? 'framework' : 'language'
}

export function languagesOf(sets: readonly PrincipleSet[]): PrincipleLanguage[] {
  return sets
    .filter((set) => set.parentId === null)
    .sort(generalThenByName)
    .map((language) => ({
      language,
      frameworks: sets.filter((set) => set.parentId === language.id).sort(byName)
    }))
}

export function generalOf(languages: readonly PrincipleLanguage[]): PrincipleSet | null {
  return languages.find((entry) => entry.language.general)?.language ?? null
}

export function withoutGeneral(languages: readonly PrincipleLanguage[]): PrincipleLanguage[] {
  return languages.filter((entry) => !entry.language.general)
}

export function setsOf(language: PrincipleLanguage): readonly PrincipleSet[] {
  return [language.language, ...language.frameworks]
}

export function languageHolding(
  languages: readonly PrincipleLanguage[],
  setId: PrincipleSetId
): PrincipleLanguage | null {
  return languages.find((language) => setsOf(language).some((set) => set.id === setId)) ?? null
}

export function setHolding(sets: readonly PrincipleSet[], principleId: PrincipleId): PrincipleSet | null {
  return sets.find((set) => set.principles.some((principle) => principle.id === principleId)) ?? null
}

export function coverageOf(set: PrincipleSet, topics: readonly PrincipleTopic[]): TopicCoverage[] {
  return topics.map((topic) => ({
    topic,
    count: set.principles.filter((principle) => principle.topicId === topic.id).length
  }))
}

function useDetail(set: PrincipleSet, use: PrincipleUse): string {
  const matches = (other: PrincipleUse): boolean => other.projectId === use.projectId
  if (!use.adoptsSet) {
    const chosen = set.principles.filter((principle) => principle.usedBy.some(matches)).length
    return `Chosen, ${chosen}`
  }
  const leftOut = set.principles.filter((principle) => principle.leftOutBy.some(matches)).length
  return leftOut === 0 ? 'Whole' : `Whole, ${leftOut} left out`
}

export function useMarksOf(set: PrincipleSet): UseMark[] {
  return set.usedBy.map((use) => ({
    projectId: use.projectId,
    projectTitle: use.projectTitle,
    detail: useDetail(set, use)
  }))
}

export function projectsUsing(language: PrincipleLanguage): string[] {
  const titles = setsOf(language).flatMap((set) => set.usedBy.map((use) => use.projectTitle))
  return [...new Set(titles)]
}

export function libraryTotals(languages: readonly PrincipleLanguage[]): LibraryTotals {
  const sets = languages.flatMap(setsOf)
  return {
    principles: sets.reduce((sum, set) => sum + set.principles.length, 0),
    languages: withoutGeneral(languages).length,
    frameworks: sets.length - languages.length
  }
}
