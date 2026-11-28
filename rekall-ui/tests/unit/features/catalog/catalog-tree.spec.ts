import { describe, expect, it } from 'vitest'
import { companyBranches } from '@/features/catalog/lib/catalog-tree'
import { figures } from './project-figures-fixtures'
import type { Company } from '@/features/catalog/model/catalog'
import type { CompanyId } from '@/model/branded'

const company = (id: string, name: string): Company => ({ id: id as CompanyId, name }) as Company
const companies = [company('acme', 'Acme'), company('globex', 'Globex')]
const projects = [
  figures('chassis', { reviewing: 4 }, { companyId: 'acme' as CompanyId }),
  figures('legacy', { reviewing: 9 }, { companyId: 'acme' as CompanyId, status: 'ARCHIVED' }),
  figures('warehouse', {}, { companyId: 'globex' as CompanyId, taskKey: 'WH' })
]

function listed(needle: string): [string, string[]][] {
  return companyBranches(companies, projects, needle).map((branch) => [branch.company.name, branch.shown.map((one) => one.project.title)])
}

describe('companyBranches', () => {
  it('lists every company with its unarchived projects and counts what waits in them', () => {
    expect(listed('')).toEqual([['Acme', ['chassis']], ['Globex', ['warehouse']]])
    expect(companyBranches(companies, projects, '')[0]).toMatchObject({ projectCount: 1, reviewing: 4 })
  })

  it('keeps a company the needle names with all its projects', () => {
    expect(listed('glob')).toEqual([['Globex', ['warehouse']]])
  })

  it('otherwise keeps only the projects found by title, label or task key', () => {
    expect(listed('wh')).toEqual([['Globex', ['warehouse']]])
    expect(listed('chas')).toEqual([['Acme', ['chassis']]])
    expect(listed('zzz')).toEqual([])
  })
})
