import type { ProjectFigures } from '@/features/catalog/model/project-figures'

export type ProjectSortKey = 'title' | 'company' | 'review' | 'running' | 'open' | 'done' | 'week' | 'tokens' | 'updated'

export interface ProjectSort {
  readonly key: ProjectSortKey
  readonly reversed: boolean
}

export const DEFAULT_PROJECT_SORT: ProjectSort = { key: 'review', reversed: false }

type Comparison = (a: ProjectFigures, b: ProjectFigures) => number

function newestFirst(a: ProjectFigures, b: ProjectFigures): number {
  return Date.parse(b.project.updatedAt) - Date.parse(a.project.updatedAt)
}

function largestFirst(read: (one: ProjectFigures) => number): Comparison {
  return (a, b) => read(b) - read(a)
}

function alphabetical(read: (one: ProjectFigures) => string): Comparison {
  return (a, b) => read(a).localeCompare(read(b))
}

/** The order each column starts in: names from A, numbers from the largest, the newest update first. */
const NATURAL_ORDER: Readonly<Record<ProjectSortKey, Comparison>> = {
  title: alphabetical((one) => one.project.title),
  company: alphabetical((one) => one.project.companyName),
  review: largestFirst((one) => one.reviewing),
  running: largestFirst((one) => one.composition.active),
  open: largestFirst((one) => one.composition.todo),
  done: largestFirst((one) => one.composition.filed),
  week: largestFirst((one) => one.weekSeconds),
  tokens: largestFirst((one) => one.tokens),
  updated: newestFirst
}

/** Compares two projects under the chosen column, breaking ties newest first. */
export function compareProjects(a: ProjectFigures, b: ProjectFigures, sort: ProjectSort): number {
  const direction = sort.reversed ? -1 : 1
  return direction * NATURAL_ORDER[sort.key](a, b) || newestFirst(a, b)
}

/** Ordered by the chosen column; projects that tie stay newest first. */
export function sortProjects(figures: readonly ProjectFigures[], sort: ProjectSort): ProjectFigures[] {
  return [...figures].sort((a, b) => compareProjects(a, b, sort))
}

/** Pressing the column in use turns its order round; another column starts in its own. */
export function sortAfterPressing(current: ProjectSort, key: ProjectSortKey): ProjectSort {
  return { key, reversed: current.key === key && !current.reversed }
}
