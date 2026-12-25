import { describe, expect, it } from 'vitest'
import { sessionHome, sessionHomeLocation } from '@/features/claude/lib/session-home'
import type { TerminalMode } from '@/features/claude/model/terminal'
import { asKnowledgeChangeId, asProjectSectionId, type ProjectId, type TerminalId } from '@/model/branded'

const SESSION = { id: 'term-1' as TerminalId, projectId: 'p-1' as ProjectId }

describe('the screen a session on a project alone opens on', () => {
  it.each([
    [['AUTOCONFIGURE', 'CONSOLIDATE', 'BLUEPRINT', 'SCAN_COMPONENTS', 'HARVEST', 'DISCUSS_PAGE', 'DISCUSS_KNOWLEDGE'], 'knowledge'],
    [['INVENTORY', 'ASSESS', 'ASSESS_ALL'], 'security'],
    [['DISCUSS_PRINCIPLE'], 'principles'],
    [['GENERATE', 'EXPLAIN', 'RECONCILE_DIAGRAM', 'ASK_STEP'], 'diagrams']
  ] as const)('%s open on %s', (modes, home) => {
    expect(modes.map((mode: TerminalMode) => sessionHome(mode))).toEqual(modes.map(() => home))
  })

  it('opens the sheet over the page already shown on the project\'s Knowledge tab', () => {
    const current = { name: 'project-detail', params: { id: 'p-1', tab: 'knowledge', view: 'page', record: 's-1' }, query: { entry: 'e-1' } }

    expect(sessionHomeLocation({ ...SESSION, mode: 'CONSOLIDATE' }, current)).toEqual({ query: { entry: 'e-1', session: 'term-1' } })
  })

  it('opens the Knowledge tab of the session\'s project from anywhere else', () => {
    const current = { name: 'project-detail', params: { id: 'p-2', tab: 'knowledge' }, query: {} }

    expect(sessionHomeLocation({ ...SESSION, mode: 'HARVEST' }, current)).toEqual({ path: '/projects/p-1/knowledge', query: { session: 'term-1' } })
  })

  it('opens a principle discussion beside whatever the library already shows', () => {
    const current = { name: 'principles', params: { setId: 'rust' }, query: { focus: 'language' } }

    expect(sessionHomeLocation({ ...SESSION, mode: 'DISCUSS_PRINCIPLE' }, current)).toEqual({ query: { focus: 'language', session: 'term-1' } })
  })

  it('opens a principle discussion in the library from anywhere else', () => {
    const current = { name: 'projects', params: {}, query: { tab: 'x' } }

    expect(sessionHomeLocation({ ...SESSION, mode: 'DISCUSS_PRINCIPLE' }, current)).toEqual({ name: 'principles', query: { session: 'term-1' } })
  })

  it('shows an inventory beside the project\'s dependencies on Security', () => {
    const location = sessionHomeLocation({ ...SESSION, mode: 'INVENTORY' }, { name: 'projects', params: {}, query: {} })

    expect(location).toMatchObject({ name: 'security', query: { project: 'p-1', tab: 'dependencies', session: 'term-1' } })
  })

  describe('knowledge_page_discussion', () => {
    const current = { name: 'projects', params: {}, query: {} }

    it('opens a saved page discussion on the page it is about', () => {
      const discussion = { kind: 'page', id: asProjectSectionId('s-1') } as const

      expect(sessionHomeLocation({ ...SESSION, mode: 'DISCUSS_PAGE', discussion }, current)).toEqual({
        path: '/projects/p-1/knowledge/page/s-1',
        query: { session: 'term-1' }
      })
    })

    it('opens a proposal discussion on the change it is about, even from another change', () => {
      const discussion = { kind: 'change', id: asKnowledgeChangeId('c-1') } as const
      const onOtherChange = { name: 'project-detail', params: { id: 'p-1', tab: 'knowledge', view: 'changes', record: 'c-2' }, query: {} }

      expect(sessionHomeLocation({ ...SESSION, mode: 'DISCUSS_PAGE', discussion }, onOtherChange)).toEqual({
        path: '/projects/p-1/knowledge/changes/c-1',
        query: { session: 'term-1' }
      })
    })
  })
})
