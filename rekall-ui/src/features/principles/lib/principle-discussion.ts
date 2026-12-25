import type { Project, Task } from '@/features/catalog/model/catalog'
import type { PrinciplePlace, PrincipleSeed } from '@/features/claude/model/terminal'
import type { PrincipleLanguage, PrincipleSet, PrincipleTopic } from '@/features/principles/model/principles'
import { languageHolding, setsOf, withoutGeneral } from '@/features/principles/lib/principle-library'
import type { PrincipleSetId, PrincipleTopicId, ProjectId } from '@/model/branded'

export const OWN_PLACE = 'own'

const REQUEST_MAX = 2000
const OWN_PREFIX = 'Only for this project: '

export type DiscussedPlace = PrincipleSetId | typeof OWN_PLACE

export interface DiscussionStart {
  readonly projectId: ProjectId
  readonly idea: string
  readonly place: DiscussedPlace | null
  readonly topicId: PrincipleTopicId | null
}

export interface MapSpot {
  readonly setId: PrincipleSetId
  readonly topicId: PrincipleTopicId
}

export interface PlaceOption {
  readonly value: string
  readonly label: string
  readonly group?: string
}

type Worked = Pick<Task, 'projectId' | 'updatedAt'>
type Folder = Pick<Project, 'id' | 'repoFolder' | 'status'>

export function ideaLimit(place: DiscussedPlace | null): number {
  return place === OWN_PLACE ? REQUEST_MAX - OWN_PREFIX.length : REQUEST_MAX
}

export function requestOf(start: Pick<DiscussionStart, 'idea' | 'place'>): string {
  const idea = start.idea.trim()
  return start.place === OWN_PLACE ? `${OWN_PREFIX}${idea}` : idea
}

export function ideaOf(seed: PrincipleSeed | undefined): string {
  const idea = seed?.idea ?? ''
  return idea.startsWith(OWN_PREFIX) ? idea.slice(OWN_PREFIX.length) : idea
}

export function placeTermsOf(
  start: Pick<DiscussionStart, 'place' | 'topicId'>,
  languages: readonly PrincipleLanguage[],
  topics: readonly PrincipleTopic[]
): PrinciplePlace {
  const holder = start.place && start.place !== OWN_PLACE ? languageHolding(languages, start.place) : null
  const framework = holder?.frameworks.find((set) => set.id === start.place)
  const topic = topics.find((candidate) => candidate.id === start.topicId)
  return {
    ...(holder ? { language: holder.language.name } : {}),
    ...(framework ? { framework: framework.name } : {}),
    ...(topic ? { topic: topic.name } : {})
  }
}

function named<T extends { readonly name: string }>(records: readonly T[], name: string): T | undefined {
  return records.find((record) => record.name.toLowerCase() === name.toLowerCase())
}

export function spotOf(
  seed: PrincipleSeed | undefined,
  languages: readonly PrincipleLanguage[],
  topics: readonly PrincipleTopic[]
): MapSpot | null {
  if (!seed?.language || !seed.topic) return null
  const language = languages.find((entry) => entry.language.name.toLowerCase() === seed.language?.toLowerCase())
  const set: PrincipleSet | undefined = seed.framework ? named(language?.frameworks ?? [], seed.framework) : language?.language
  const topic = named(topics, seed.topic)
  return set && topic ? { setId: set.id, topicId: topic.id } : null
}

export function placeOptions(languages: readonly PrincipleLanguage[], projectTitle: string | null): PlaceOption[] {
  const general = languages.filter((entry) => entry.language.general).map((entry) => ({ value: entry.language.id, label: entry.language.name }))
  const specific = withoutGeneral(languages).flatMap((entry) =>
    setsOf(entry).map((set) => ({ value: set.id, label: set.name, group: entry.language.name }))
  )
  const own = projectTitle ? [{ value: OWN_PLACE, label: `Only ${projectTitle}`, group: 'One project' }] : []
  return [...general, ...specific, ...own]
}

export function discussableProjects<T extends Folder>(projects: readonly T[]): T[] {
  return projects.filter((project) => project.repoFolder && project.status !== 'ARCHIVED')
}

export function lastWorkedProject<T extends Folder>(projects: readonly T[], tasks: readonly Worked[]): T | null {
  const open = discussableProjects(projects)
  const lastFirst = [...tasks].sort((first, second) => second.updatedAt.localeCompare(first.updatedAt))
  const worked = lastFirst.find((task) => open.some((project) => project.id === task.projectId))
  return open.find((project) => project.id === worked?.projectId) ?? open[0] ?? null
}
