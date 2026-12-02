import { describe, expect, it } from 'vitest'
import { groupProjectsByCompany } from '@/features/catalog/lib/project-groups'
import { DEFAULT_PROJECT_SORT } from '@/features/catalog/lib/project-sort'
import { project } from '../project/project-task-fixtures'
import type { Company } from '@/features/catalog/model/catalog'
import type { ProjectFigures } from '@/features/catalog/model/project-figures'
import type { CompanyId } from '@/model/branded'

const ACME = 'c-acme' as CompanyId
const GLOBEX = 'c-globex' as CompanyId
const INITECH = 'c-initech' as CompanyId

function aCompany(id: CompanyId, name: string, logoImageVersion: string | null = null): Company {
  return {
    id,
    name,
    description: null,
    logoImageVersion,
    projectCount: 0,
    taskCount: 0,
    updatedAt: '2026-10-01T10:00:00Z'
  }
}

function figuresOf(
  id: string,
  title: string,
  companyId: CompanyId,
  companyName: string,
  overrides: Partial<Omit<ProjectFigures, 'project'>> & { updatedAt?: string } = {}
): ProjectFigures {
  const { updatedAt, ...rest } = overrides
  return {
    project: project(id, title, {
      companyId,
      companyName,
      ...(updatedAt ? { updatedAt } : {})
    }),
    composition: { filed: 0, review: 0, active: 0, todo: 0 },
    reviewing: 0,
    sessionAtWork: false,
    weekSeconds: 0,
    tokens: 0,
    ...rest
  }
}

describe('groupProjectsByCompany', () => {
  it('returns an empty list when no projects match', () => {
    expect(groupProjectsByCompany([aCompany(ACME, 'Acme')], [], DEFAULT_PROJECT_SORT)).toEqual([])
  })

  it('groups projects by company, sorts each band, and computes roll-up sums', () => {
    const companies = [aCompany(ACME, 'Acme', 'v2'), aCompany(GLOBEX, 'Globex')]
    const figures = [
      figuresOf('vega', 'Vega', ACME, 'Acme', {
        composition: { filed: 1, review: 0, active: 2, todo: 3 },
        reviewing: 0,
        sessionAtWork: true,
        weekSeconds: 1800,
        tokens: 4000,
        updatedAt: '2026-10-02T10:00:00Z'
      }),
      figuresOf('orion', 'Orion', ACME, 'Acme', {
        composition: { filed: 2, review: 2, active: 1, todo: 0 },
        reviewing: 2,
        sessionAtWork: false,
        weekSeconds: 3600,
        tokens: 6000,
        updatedAt: '2026-10-01T10:00:00Z'
      }),
      figuresOf('nebula', 'Nebula', GLOBEX, 'Globex', {
        composition: { filed: 0, review: 1, active: 0, todo: 1 },
        reviewing: 1,
        sessionAtWork: false,
        weekSeconds: 900,
        tokens: 1500,
        updatedAt: '2026-10-03T10:00:00Z'
      })
    ]

    const groups = groupProjectsByCompany(companies, figures, DEFAULT_PROJECT_SORT)

    expect(groups.map((group) => group.company.name)).toEqual(['Acme', 'Globex'])
    expect(groups[0]!.company.logoImageVersion).toBe('v2')
    expect(groups[0]!.projects.map((one) => one.project.title)).toEqual(['Orion', 'Vega'])
    expect(groups[0]!.projectCount).toBe(2)
    expect(groups[0]!.reviewing).toBe(2)
    expect(groups[0]!.active).toBe(3)
    expect(groups[0]!.sessionAtWork).toBe(true)
    expect(groups[0]!.weekSeconds).toBe(5400)
    expect(groups[0]!.tokens).toBe(10000)
    expect(groups[1]!.sessionAtWork).toBe(false)
    expect(groups[1]!.reviewing).toBe(1)
  })

  it('orders bands with waiting reviews ahead of quiet companies and reverses when flipped', () => {
    const companies = [aCompany(ACME, 'Acme'), aCompany(GLOBEX, 'Globex'), aCompany(INITECH, 'Initech')]
    const figures = [
      figuresOf('alpha', 'Alpha', ACME, 'Acme', { reviewing: 0, updatedAt: '2026-10-05T10:00:00Z' }),
      figuresOf('beta', 'Beta', GLOBEX, 'Globex', { reviewing: 2, updatedAt: '2026-10-01T10:00:00Z' }),
      figuresOf('gamma', 'Gamma', INITECH, 'Initech', { reviewing: 1, updatedAt: '2026-10-02T10:00:00Z' })
    ]

    expect(groupProjectsByCompany(companies, figures, { key: 'review', reversed: false }).map((g) => g.company.name)).toEqual([
      'Globex',
      'Initech',
      'Acme'
    ])
    expect(groupProjectsByCompany(companies, figures, { key: 'review', reversed: true }).map((g) => g.company.name)).toEqual([
      'Acme',
      'Initech',
      'Globex'
    ])
  })

  it('orders bands alphabetically by company name when sorting by company', () => {
    const companies = [aCompany(GLOBEX, 'Globex'), aCompany(ACME, 'Acme')]
    const figures = [
      figuresOf('nebula', 'Nebula', GLOBEX, 'Globex', { reviewing: 5 }),
      figuresOf('orion', 'Orion', ACME, 'Acme', { reviewing: 0 })
    ]

    expect(groupProjectsByCompany(companies, figures, { key: 'company', reversed: false }).map((g) => g.company.name)).toEqual([
      'Acme',
      'Globex'
    ])
    expect(groupProjectsByCompany(companies, figures, { key: 'company', reversed: true }).map((g) => g.company.name)).toEqual([
      'Globex',
      'Acme'
    ])
  })

  it('orders bands by their leading project under other sorts with company name tie-break', () => {
    const companies = [aCompany(GLOBEX, 'Globex'), aCompany(ACME, 'Acme'), aCompany(INITECH, 'Initech')]
    const figures = [
      figuresOf('delta', 'Delta', GLOBEX, 'Globex', { weekSeconds: 1000, updatedAt: '2026-10-01T10:00:00Z' }),
      figuresOf('apollo', 'Apollo', ACME, 'Acme', { weekSeconds: 1000, updatedAt: '2026-10-01T10:00:00Z' }),
      figuresOf('zenith', 'Zenith', INITECH, 'Initech', { weekSeconds: 5000, updatedAt: '2026-10-01T10:00:00Z' })
    ]

    expect(groupProjectsByCompany(companies, figures, { key: 'week', reversed: false }).map((g) => g.company.name)).toEqual([
      'Initech',
      'Acme',
      'Globex'
    ])
    expect(groupProjectsByCompany(companies, figures, { key: 'title', reversed: false }).map((g) => g.company.name)).toEqual([
      'Acme',
      'Globex',
      'Initech'
    ])
  })

  it('falls back safely when a company entry is missing from the companies list', () => {
    const figures = [figuresOf('orphan', 'Orphan', GLOBEX, 'Globex', { updatedAt: '2026-10-04T10:00:00Z' })]

    const groups = groupProjectsByCompany([], figures, DEFAULT_PROJECT_SORT)

    expect(groups).toHaveLength(1)
    expect(groups[0]!.company.id).toBe(GLOBEX)
    expect(groups[0]!.company.name).toBe('Globex')
    expect(groups[0]!.company.logoImageVersion).toBeNull()
  })
})
