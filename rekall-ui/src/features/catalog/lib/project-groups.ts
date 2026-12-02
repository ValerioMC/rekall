import { compareProjects, sortProjects, type ProjectSort } from '@/features/catalog/lib/project-sort'
import type { Company } from '@/features/catalog/model/catalog'
import type { ProjectFigures } from '@/features/catalog/model/project-figures'
import type { CompanyId } from '@/model/branded'

/** One company's projects as a band in the All projects table, with rolled-up counts. */
export interface ProjectCompanyGroup {
  readonly company: Company
  readonly projects: readonly ProjectFigures[]
  readonly projectCount: number
  readonly reviewing: number
  readonly active: number
  readonly sessionAtWork: boolean
  readonly weekSeconds: number
  readonly tokens: number
}

function fallbackCompany(first: ProjectFigures, projectCount: number): Company {
  return {
    id: first.project.companyId,
    name: first.project.companyName,
    description: null,
    logoImageVersion: null,
    projectCount,
    taskCount: 0,
    updatedAt: first.project.updatedAt
  }
}

function compareGroupNames(a: ProjectCompanyGroup, b: ProjectCompanyGroup): number {
  return a.company.name.localeCompare(b.company.name) || a.company.id.localeCompare(b.company.id)
}

function compareGroups(a: ProjectCompanyGroup, b: ProjectCompanyGroup, sort: ProjectSort): number {
  const direction = sort.reversed ? -1 : 1
  if (sort.key === 'company') {
    return direction * a.company.name.localeCompare(b.company.name) || a.company.id.localeCompare(b.company.id)
  }
  const leadA = a.projects[0]
  const leadB = b.projects[0]
  if (sort.key === 'review') {
    const byReview = direction * (b.reviewing - a.reviewing)
    if (byReview !== 0) return byReview
  }
  if (leadA && leadB) {
    const byLead = compareProjects(leadA, leadB, sort)
    if (byLead !== 0) return byLead
  }
  return compareGroupNames(a, b)
}

function buildGroup(company: Company, items: readonly ProjectFigures[], sort: ProjectSort): ProjectCompanyGroup {
  const projects = sortProjects(items, sort)
  let reviewing = 0
  let active = 0
  let sessionAtWork = false
  let weekSeconds = 0
  let tokens = 0
  for (const one of projects) {
    reviewing += one.reviewing
    active += one.composition.active
    sessionAtWork = sessionAtWork || one.sessionAtWork
    weekSeconds += one.weekSeconds
    tokens += one.tokens
  }
  return { company, projects, projectCount: projects.length, reviewing, active, sessionAtWork, weekSeconds, tokens }
}

/** Groups filtered project figures by company, sorts each band internally, and orders bands deterministically. */
export function groupProjectsByCompany(
  companies: readonly Company[],
  figures: readonly ProjectFigures[],
  sort: ProjectSort
): ProjectCompanyGroup[] {
  if (figures.length === 0) return []
  const byId = new Map(companies.map((company) => [company.id, company]))
  const buckets = new Map<CompanyId, ProjectFigures[]>()
  for (const one of figures) {
    const list = buckets.get(one.project.companyId)
    if (list) list.push(one)
    else buckets.set(one.project.companyId, [one])
  }
  const groups: ProjectCompanyGroup[] = []
  for (const [companyId, items] of buckets) {
    const first = items[0]
    if (!first) continue
    const company = byId.get(companyId) ?? fallbackCompany(first, items.length)
    groups.push(buildGroup(company, items, sort))
  }
  return groups.sort((a, b) => compareGroups(a, b, sort))
}
