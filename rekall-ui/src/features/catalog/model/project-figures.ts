import type { ProjectComposition } from '@/features/catalog/lib/project-composition'
import type { Project } from '@/features/catalog/model/catalog'

/** One project with the numbers a list of projects shows for it. */
export interface ProjectFigures {
  readonly project: Project
  /** The project's tasks by where they stand. */
  readonly composition: ProjectComposition
  /** Claimed steps and tasks handed in whole that wait for a decision. */
  readonly reviewing: number
  readonly sessionAtWork: boolean
  readonly weekSeconds: number
  readonly tokens: number
}
