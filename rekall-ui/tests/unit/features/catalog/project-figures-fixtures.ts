import { project } from '../project/project-task-fixtures'
import type { ProjectFigures } from '@/features/catalog/model/project-figures'
import type { Project } from '@/features/catalog/model/catalog'

export function figures(
  title: string,
  { updatedAt = '2026-11-01T00:00:00Z', ...numbers }: Partial<Omit<ProjectFigures, 'project'>> & { updatedAt?: string } = {},
  overrides: Partial<Project> = {}
): ProjectFigures {
  return {
    project: project(title, title, { updatedAt, ...overrides }),
    composition: { filed: 0, review: 0, active: 0, todo: 0 },
    reviewing: 0,
    sessionAtWork: false,
    weekSeconds: 0,
    tokens: 0,
    ...numbers
  }
}
