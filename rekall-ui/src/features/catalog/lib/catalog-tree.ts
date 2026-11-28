import { matchesStatusChoice } from '@/features/catalog/lib/project-filter'
import { reviewingOf } from '@/features/catalog/lib/project-figures'
import type { Company, Project } from '@/features/catalog/model/catalog'
import type { ProjectFigures } from '@/features/catalog/model/project-figures'

export interface CompanyBranch {
  readonly company: Company
  /** The projects listed under the company: all of them, or the ones the needle finds. */
  readonly shown: readonly ProjectFigures[]
  readonly projectCount: number
  readonly reviewing: number
}

function holds(text: string, needle: string): boolean {
  return text.toLowerCase().includes(needle)
}

function projectMatches(project: Project, needle: string): boolean {
  return holds(project.title, needle) || holds(project.label, needle) || holds(project.taskKey, needle)
}

/** The companies of the tree with their unarchived projects. A needle keeps a company it names whole, and otherwise only the projects it finds. */
export function companyBranches(
  companies: readonly Company[],
  figures: readonly ProjectFigures[],
  needle: string
): CompanyBranch[] {
  const sought = needle.trim().toLowerCase()
  return companies.flatMap((company) => {
    const listed = figures.filter(
      (one) => one.project.companyId === company.id && matchesStatusChoice(one.project, 'ALL')
    )
    const named = sought === '' || holds(company.name, sought)
    const shown = named ? listed : listed.filter((one) => projectMatches(one.project, sought))
    if (!named && shown.length === 0) return []
    return [{ company, shown, projectCount: listed.length, reviewing: reviewingOf(listed) }]
  })
}
