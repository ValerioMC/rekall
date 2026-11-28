import { describe, expect, it } from 'vitest'
import { DEFAULT_PROJECT_SORT, sortAfterPressing, sortProjects } from '@/features/catalog/lib/project-sort'
import { figures } from './project-figures-fixtures'

const quiet = figures('quiet', { updatedAt: '2026-11-01T00:00:00Z', weekSeconds: 900 })
const waiting = figures('waiting', { updatedAt: '2026-10-01T00:00:00Z', reviewing: 3 })
const fresh = figures('fresh', { updatedAt: '2026-11-20T00:00:00Z' })

function titles(list: ReturnType<typeof sortProjects>): string[] {
  return list.map((one) => one.project.title)
}

describe('sortProjects', () => {
  it('starts with what waits for review, then the most recently updated', () => {
    expect(titles(sortProjects([quiet, waiting, fresh], DEFAULT_PROJECT_SORT))).toEqual(['waiting', 'fresh', 'quiet'])
  })

  it('orders a number from the largest and a name from A', () => {
    expect(titles(sortProjects([waiting, quiet, fresh], { key: 'week', reversed: false }))).toEqual(['quiet', 'fresh', 'waiting'])
    expect(titles(sortProjects([waiting, quiet, fresh], { key: 'title', reversed: false }))).toEqual(['fresh', 'quiet', 'waiting'])
  })

  it('turns an order round, projects that tie staying newest first', () => {
    expect(titles(sortProjects([waiting, quiet, fresh], { key: 'review', reversed: true }))).toEqual(['fresh', 'quiet', 'waiting'])
  })
})

describe('sortAfterPressing', () => {
  it('turns the column in use round and starts another in its own order', () => {
    const turned = sortAfterPressing(DEFAULT_PROJECT_SORT, 'review')

    expect(turned).toEqual({ key: 'review', reversed: true })
    expect(sortAfterPressing(turned, 'review')).toEqual({ key: 'review', reversed: false })
    expect(sortAfterPressing(turned, 'tokens')).toEqual({ key: 'tokens', reversed: false })
  })
})
