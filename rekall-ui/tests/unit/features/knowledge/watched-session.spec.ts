import { describe, expect, it } from 'vitest'
import { sessionCarriedTo, type KnowledgePlace } from '@/features/knowledge/lib/watched-session'

function place(path: string, tab: string, query: KnowledgePlace['query'] = {}, id = 'p-1'): KnowledgePlace {
  return { name: 'project-detail', path, params: { id, tab }, query }
}

const WATCHING = place('/projects/p-1/knowledge/page/s-1', 'knowledge', { session: 'term-1' })

describe('the session sheet across the Knowledge tab', () => {
  it('stays open on a move to another view of the same tab', () => {
    expect(sessionCarriedTo(WATCHING, place('/projects/p-1/knowledge/changes', 'knowledge'))).toBe('term-1')
  })

  it('closes when it is closed on the same page', () => {
    expect(sessionCarriedTo(WATCHING, place('/projects/p-1/knowledge/page/s-1', 'knowledge'))).toBeNull()
  })

  it.each([
    ['another tab', place('/projects/p-1/diagrams', 'diagrams')],
    ['another project', place('/projects/p-2/knowledge', 'knowledge', {}, 'p-2')]
  ])('stays behind on a move to %s', (_where, to) => {
    expect(sessionCarriedTo(WATCHING, to)).toBeNull()
  })

  it('is left behind when the session belongs to the page it was opened on', () => {
    const to = place('/projects/p-1/knowledge/changes', 'knowledge')

    expect(sessionCarriedTo(WATCHING, to, (session) => session !== 'term-1')).toBeNull()
    expect(sessionCarriedTo(WATCHING, to, (session) => session !== 'term-2')).toBe('term-1')
  })
})
