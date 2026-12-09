import { describe, expect, it } from 'vitest'
import { flattenSections, hitPath, paletteResults, queryTerms } from '@/features/search/lib/palette-entries'
import type { PaletteSources } from '@/features/search/lib/palette-entries'
import type { PaletteScope } from '@/features/search/model/palette'
import type { RekallDocument } from '@/features/notes/model/document'
import type { SearchHit } from '@/features/search/model/search'
import type { DocumentId, KnowledgeEntryId, ProjectId, ProjectSectionId, TaskId, TaskStepId } from '@/model/branded'
import { project, step, task } from '../project/project-task-fixtures'

const vega = 'vega' as ProjectId
const orion = 'orion' as ProjectId

const note: RekallDocument = {
  id: 'd1' as DocumentId,
  title: 'cluster.md',
  kind: 'notes',
  bodyMarkdown: '',
  taskId: 't1' as TaskId,
  contextMode: 'FULL',
  anchor: 'note:00000000',
  updatedAt: '2026-09-01T10:00:00Z'
}

const textHit = (overrides: Partial<SearchHit>): SearchHit => ({
  kind: 'DESCRIPTION',
  projectId: 'vega' as ProjectId,
  taskId: 't1' as TaskId,
  stepId: null,
  documentId: null,
  pageId: null,
  entryId: null,
  title: 'Settlement',
  where: 'project:vega task:t1',
  excerpt: 'The nightly settlement batch.',
  ...overrides
})

const knowledgeHit = (overrides: Partial<SearchHit>): SearchHit =>
  textHit({ kind: 'PAGE', taskId: null, pageId: 'monitoring' as ProjectSectionId, title: 'Monitoring', where: 'project:vega', ...overrides })

const sources: PaletteSources = {
  projects: [project('vega', 'Vega Platform'), project('orion', 'Orion')],
  tasks: [
    task('t1', { title: 'Report builder', projectId: vega, projectLabel: 'vega' }),
    task('t2', { title: 'Retry policy', code: 'PR-2', projectId: vega, projectLabel: 'vega', anchor: 'project:vega task:PR-2' })
  ],
  documents: [note],
  steps: [step('s1', 't2', 'CLAIMED'), step('s2', 't2', 'CLAIMED')],
  textHits: [],
  pinnedProjectIds: [],
  recentProjectIds: []
}

function groupsOf(query: string, over: Partial<PaletteSources> = {}, scope: PaletteScope = 'all'): string[] {
  return paletteResults(query, { ...sources, ...over }, scope).sections.map((section) => section.group)
}

function entriesOf(query: string, over: Partial<PaletteSources> = {}, scope: PaletteScope = 'all') {
  return flattenSections(paletteResults(query, { ...sources, ...over }, scope).sections)
}

describe('queryTerms', () => {
  it('drops a pasted /rk and the anchor keys, so an anchor is found by its parts', () => {
    expect(queryTerms('/rk project:vega task:PR-2')).toEqual(['vega', 'pr-2'])
  })
})

describe('paletteResults with nothing typed', () => {
  it('opens on the pinned projects, then the recent ones, each once, and the tasks waiting on a review', () => {
    const results = paletteResults('', { ...sources, pinnedProjectIds: [orion], recentProjectIds: [vega, orion] }, 'all')

    expect(results.sections.map((section) => [section.label, section.entries.map((entry) => entry.title)])).toEqual([
      ['Your projects', ['Orion', 'Vega Platform']],
      ['Waiting on you', ['Retry policy']]
    ])
  })

  it('leaves out an archived project among the recent ones', () => {
    const archived = project('old', 'Old', { status: 'ARCHIVED' })

    const titles = entriesOf('', { projects: [...sources.projects, archived], recentProjectIds: ['old' as ProjectId, vega] }).map((e) => e.title)

    expect(titles).toContain('Vega Platform')
    expect(titles).not.toContain('Old')
  })

  it('falls back to every group when there is nothing of the reader to lead with', () => {
    expect(groupsOf('', { steps: [] })).toEqual(['Projects', 'Tasks', 'Notes', 'Go to'])
  })

  it('lists a whole group when it is the scope, so every project can be browsed', () => {
    expect(entriesOf('', {}, 'Projects').map((entry) => entry.title)).toEqual(['Vega Platform', 'Orion'])
  })
})

describe('paletteResults for a query', () => {
  it.each([['Companies', '/companies'], ['Connections', '/connections']])('keeps %s available in Go to', (title, path) => {
    expect(entriesOf(title, {}, 'Go to')).toContainEqual(expect.objectContaining({
      title,
      target: { kind: 'path', to: path }
    }))
  })

  it('narrows each group to what the query names, in the group order, and leaves out an empty one', () => {
    expect(groupsOf('vega')).toEqual(['Projects', 'Tasks'])
    expect(entriesOf('retry').map((entry) => entry.title)).toEqual(['Retry policy'])
  })

  it('finds a task by its code and a project by its anchor', () => {
    expect(entriesOf('/rk project:vega').map((entry) => entry.key)).toEqual(['project:vega', 'task:t1', 'task:t2'])
    expect(entriesOf('pr-2').map((entry) => entry.key)).toEqual(['task:t2'])
  })

  it('names the company beside a project, with its anchor', () => {
    const entry = entriesOf('vega').find((candidate) => candidate.key === 'project:vega')!

    expect(entry.subtitle).toBe('Acme')
    expect(entry.anchor).toBe('project:vega')
    expect(entry.target).toEqual({ kind: 'path', to: '/projects/vega' })
  })

  it('shows a task with its company and project, its anchor, its stored status and how many claims wait on it', () => {
    const [plain, waiting] = entriesOf('', { tasks: [sources.tasks[0]!, { ...sources.tasks[1]!, status: 'BLOCKED' }] }, 'Tasks')

    expect(plain).toMatchObject({ subtitle: 'Acme / Vega', anchor: 'task:t1', taskRow: { needs: 0, task: { status: 'IN_PROGRESS' } } })
    expect(plain!.mark).toMatchObject({ kind: 'project', projectId: 'vega' })
    expect(waiting).toMatchObject({ anchor: 'task:PR-2', taskRow: { needs: 2, task: { status: 'BLOCKED' } } })
    expect(plain!.target).toEqual({ kind: 'path', to: '/task/t1' })
  })

  it('opens a note on its task, in the notes tab, and says which project it is in', () => {
    const entry = entriesOf('cluster')[0]!

    expect(entry.target).toEqual({ kind: 'path', to: '/task/t1/notes/d1' })
    expect(entry.subtitle).toBe('on Report builder')
    expect(entry.owner).toMatchObject({ projectId: 'vega', label: 'Acme / Vega Platform' })
  })

  it('lists the text the server found last, each hit leading to the tab that shows it', () => {
    const textHits = [
      textHit({ kind: 'STEP', stepId: 's1' as TaskStepId, title: 'Wire the batch' }),
      textHit({ kind: 'NOTE', documentId: 'd1' as DocumentId })
    ]
    const entries = entriesOf('settlement batch', { textHits })

    expect(entries.map((entry) => entry.group)).toEqual(['In the text', 'In the text'])
    expect(entries.map((entry) => entry.target.to)).toEqual(['/task/t1/plan', '/task/t1/notes/d1'])
    expect(entries[0]).toMatchObject({ excerpt: 'The nightly settlement batch.', anchor: 'task:t1' })
    expect(entries[0]!.owner).toMatchObject({ label: 'Acme / Vega Platform' })
  })
})

describe('knowledge results', () => {
  const textHits = [
    textHit({ kind: 'STEP', stepId: 's1' as TaskStepId }),
    knowledgeHit({}),
    knowledgeHit({ kind: 'ENTRY', entryId: 'dashboard' as KnowledgeEntryId, title: 'Payments dashboard' })
  ]

  it('lists pages and entries under Knowledge, labelled, with their project, ahead of the text of tasks', () => {
    const results = paletteResults('settlement batch', { ...sources, textHits }, 'all')

    expect(results.sections.map((section) => section.label)).toEqual(['Knowledge', 'In the text of tasks'])
    const [page, entry] = results.sections[0]!.entries
    expect(page).toMatchObject({ title: 'Monitoring', anchor: 'project:vega', mark: { kind: 'text', label: 'Page' } })
    expect(page!.owner).toMatchObject({ label: 'Acme / Vega Platform' })
    expect(entry!.mark).toEqual({ kind: 'text', label: 'Where to find it' })
    expect(results.counts).toMatchObject({ Knowledge: 2, 'In the text': 1 })
  })

  it('opens each on its page in the Knowledge tab, an entry marked', () => {
    const targets = entriesOf('settlement batch', { textHits }, 'Knowledge').map((entry) => entry.target)

    expect(targets).toEqual([
      { kind: 'path', to: '/projects/vega/knowledge/page/monitoring' },
      { kind: 'path', to: '/projects/vega/knowledge/page/monitoring?entry=dashboard' }
    ])
  })
})

describe('the scopes', () => {
  const manyTasks = Array.from({ length: 7 }, (_, index) => task(`m${index}`, { title: `Batch job ${index}`, projectId: vega }))

  it('shows a few rows of each group on All, and says how many the group found', () => {
    const results = paletteResults('batch', { ...sources, tasks: manyTasks }, 'all')

    expect(results.sections).toHaveLength(1)
    expect(results.sections[0]!.entries).toHaveLength(4)
    expect(results.sections[0]!.total).toBe(7)
  })

  it('shows one group in full when it is the scope', () => {
    const results = paletteResults('batch', { ...sources, tasks: manyTasks }, 'Tasks')

    expect(results.sections[0]!.entries).toHaveLength(7)
  })

  it('counts what each group found, and has no text count before the text is searched', () => {
    const typed = paletteResults('/rk project:vega', sources, 'all').counts
    expect(typed).toEqual({ Projects: 1, Tasks: 2, Notes: 0, Knowledge: null, 'Go to': 0, 'In the text': null })

    const searched = paletteResults('vega settlement', { ...sources, textHits: [textHit({})] }, 'all').counts
    expect(searched['In the text']).toBe(1)
  })
})

describe('hitPath', () => {
  it('sends each kind of hit to the tab that shows that text', () => {
    expect(hitPath(textHit({ kind: 'WRAPUP' }))).toBe('/task/t1/wrapup')
    expect(hitPath(textHit({ kind: 'DESCRIPTION' }))).toBe('/task/t1/description')
    expect(hitPath(textHit({ kind: 'STEP', stepId: 's1' as TaskStepId }))).toBe('/task/t1/plan')
  })

  it('has no place for a hit with no task', () => {
    expect(hitPath(textHit({ taskId: null }))).toBeNull()
    expect(hitPath(textHit({ kind: 'NOTE', taskId: null, documentId: 'd1' as DocumentId }))).toBeNull()
  })
})
