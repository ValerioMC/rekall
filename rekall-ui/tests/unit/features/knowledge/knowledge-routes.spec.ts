import { describe, expect, it, vi } from 'vitest'
import { knowledgeAddressOf, knowledgePath } from '@/features/knowledge/lib/knowledge-address'
import { router } from '@/router'
import { asKnowledgeChangeId, asKnowledgeEntryId, asKnowledgeRunId, asProjectComponentId, asProjectId, asProjectSectionId } from '@/model/branded'

vi.mock('@/features/catalog/components/ProjectDetailPage.vue', () => ({ default: { template: '<div />' } }))

const PROJECT = asProjectId('p-1')

describe('the addresses of the Knowledge tab', () => {
  it.each(['pages', 'components'])('leads the old %s address to the tab', async (old) => {
    await router.push(`/projects/p-1/${old}`)

    expect(router.currentRoute.value.path).toBe('/projects/p-1/knowledge')
    expect(router.currentRoute.value.params['tab']).toBe('knowledge')
  })

  it.each([
    [{ view: 'first' } as const, '/projects/p-1/knowledge'],
    [{ view: 'places' } as const, '/projects/p-1/knowledge/places'],
    [{ view: 'changes', changeId: null } as const, '/projects/p-1/knowledge/changes'],
    [{ view: 'changes', changeId: asKnowledgeChangeId('c-1') } as const, '/projects/p-1/knowledge/changes/c-1'],
    [{ view: 'restructures', runId: null } as const, '/projects/p-1/knowledge/changes/restructures'],
    [{ view: 'restructures', runId: asKnowledgeRunId('r-1') } as const, '/projects/p-1/knowledge/changes/restructures/r-1'],
    [{ view: 'page', pageId: asProjectSectionId('s-1'), history: false } as const, '/projects/p-1/knowledge/page/s-1'],
    [{ view: 'component', componentId: asProjectComponentId('k-1'), history: true } as const, '/projects/p-1/knowledge/component/k-1/history'],
    [
      { view: 'page', pageId: asProjectSectionId('s-1'), history: false, entryId: asKnowledgeEntryId('e-1') } as const,
      '/projects/p-1/knowledge/page/s-1?entry=e-1'
    ]
  ])('writes %o as a path the router reads back', async (address, path) => {
    expect(knowledgePath(PROJECT, address)).toBe(path)

    await router.push(path)
    const { view, record, sub } = router.currentRoute.value.params as Record<string, string>
    const entry = router.currentRoute.value.query['entry'] as string | undefined

    expect(knowledgeAddressOf({ view, record, sub, entry })).toEqual(address)
  })

  it('reads an address it does not know as the tab itself', () => {
    expect(knowledgeAddressOf({ view: 'elsewhere' })).toEqual({ view: 'first' })
    expect(knowledgeAddressOf({ view: 'page' })).toEqual({ view: 'first' })
  })
})
