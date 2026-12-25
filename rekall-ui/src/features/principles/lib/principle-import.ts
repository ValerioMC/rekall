import type {
  PlaceKind,
  PrincipleImportEntry,
  PrincipleImportPreview,
  PrincipleImportSource
} from '@/features/principles/model/principles'
import type { PrincipleId } from '@/model/branded'

const GENERAL = 'General'

export const IMPORT_FILE_MAX_BYTES = 8 * 1024 * 1024

export interface ImportPlace {
  readonly key: string
  readonly name: string
  readonly kind: PlaceKind
  readonly isNew: boolean
  readonly whole: boolean
  readonly beyondFile: number
  readonly principles: readonly PrincipleImportEntry[]
}

export interface StateCounts {
  readonly added: number
  readonly same: number
  readonly different: number
}

export interface ImportSide {
  readonly topic: string
  readonly bodyMarkdown: string
}

export interface ImportDifference {
  readonly id: PrincipleId
  readonly title: string
  readonly place: string
  readonly here: ImportSide
  readonly file: ImportSide
  readonly otherProjects: readonly string[]
  readonly textDiffers: boolean
  readonly topicDiffers: boolean
}

export function importPlaces(preview: PrincipleImportPreview, projectTitle: string): ImportPlace[] {
  const shared = generalFirst(preview.sources.map((source) => sharedPlace(source, preview)))
  if (preview.own.length === 0) return shared
  const own: ImportPlace = {
    key: 'own',
    name: `${projectTitle}’s own`,
    kind: 'own',
    isNew: false,
    whole: false,
    beyondFile: 0,
    principles: preview.own
  }
  return [...shared, own]
}

export function entriesOf(places: readonly ImportPlace[]): PrincipleImportEntry[] {
  return places.flatMap((place) => place.principles)
}

export function countStates(entries: readonly PrincipleImportEntry[]): StateCounts {
  const count = (state: PrincipleImportEntry['state']): number => entries.filter((entry) => entry.state === state).length
  return { added: count('NEW'), same: count('SAME'), different: count('DIFFERENT') }
}

export function differencesIn(places: readonly ImportPlace[]): ImportDifference[] {
  return places.flatMap((place) => place.principles.flatMap((entry) => differenceOf(place, entry)))
}

export function createsPlaces(preview: PrincipleImportPreview): boolean {
  return preview.newLanguages.length + preview.newFrameworks.length + preview.newTopics.length > 0
}

export function bringsNothing(preview: PrincipleImportPreview): boolean {
  const entries = [...preview.sources.flatMap((source) => source.principles), ...preview.own]
  return !preview.changesChoice && entries.every((entry) => entry.state === 'SAME')
}

export function wouldChange(preview: PrincipleImportPreview, overwriteIds: readonly PrincipleId[]): boolean {
  const entries = [...preview.sources.flatMap((source) => source.principles), ...preview.own]
  return (
    preview.changesChoice ||
    createsPlaces(preview) ||
    overwriteIds.length > 0 ||
    entries.some((entry) => entry.state === 'NEW')
  )
}

function generalFirst(places: readonly ImportPlace[]): ImportPlace[] {
  const isGeneral = (place: ImportPlace): boolean => place.kind === 'general'
  return [...places.filter(isGeneral), ...places.filter((place) => !isGeneral(place))]
}

function sourceKind(source: PrincipleImportSource): PlaceKind {
  if (source.framework !== null) return 'framework'
  return sameName(source.language, GENERAL) ? 'general' : 'language'
}

function sharedPlace(source: PrincipleImportSource, preview: PrincipleImportPreview): ImportPlace {
  const name = source.framework ?? source.language
  const created = source.framework === null ? preview.newLanguages : preview.newFrameworks
  const kind = sourceKind(source)
  const known = source.applyingBeyondFile > 0 || source.principles.some((entry) => entry.held !== null)
  return {
    key: `${source.language}/${source.framework ?? ''}`,
    name,
    kind,
    isNew: kind !== 'general' && !known && created.some((other) => sameName(other, name)),
    whole: source.use === 'WHOLE',
    beyondFile: source.applyingBeyondFile,
    principles: source.principles
  }
}

function differenceOf(place: ImportPlace, entry: PrincipleImportEntry): ImportDifference[] {
  if (entry.state !== 'DIFFERENT' || entry.held === null) return []
  return [
    {
      id: entry.held.id,
      title: entry.title,
      place: place.name,
      here: { topic: entry.held.topic, bodyMarkdown: entry.held.bodyMarkdown },
      file: { topic: entry.topic, bodyMarkdown: entry.bodyMarkdown },
      otherProjects: entry.held.otherProjects,
      textDiffers: entry.held.bodyMarkdown !== entry.bodyMarkdown,
      topicDiffers: !sameName(entry.held.topic, entry.topic)
    }
  ]
}

function sameName(one: string, other: string): boolean {
  return one.toLowerCase() === other.toLowerCase()
}
