import { describe, expect, it } from 'vitest'
import { sectionRows, type SectionFacts } from '@/features/catalog/lib/project-sections'

const quiet: SectionFacts = {
  openTasks: 0,
  waitingTasks: 0,
  underWayTasks: 0,
  hasBlueprint: false,
  pages: 0,
  components: 0,
  pendingChanges: 0,
  principles: 0,
  diagrams: 0,
  graphs: 0,
  bindings: [],
  hasFolder: false,
  taskKey: 'PA',
  autoCommit: false
}

const rowOf = (facts: Partial<SectionFacts>, tab: string) => sectionRows({ ...quiet, ...facts }).find((row) => row.tab === tab)

describe('sectionRows', () => {
  it('keeps the order and the names of the project tabs', () => {
    expect(sectionRows(quiet).map((row) => row.label)).toEqual([
      'Tasks', 'Blueprint', 'Knowledge', 'Principles', 'Diagrams', 'Deployment', 'Connections', 'Settings'
    ])
  })

  it('says a quiet project has nothing under way and counts nothing', () => {
    expect(rowOf({}, 'tasks')).toMatchObject({ line: 'Nothing under way', count: '0 open', waiting: 0 })
    expect(rowOf({}, 'diagrams')).toMatchObject({ line: 'None yet', count: '' })
    expect(rowOf({}, 'deployment')).toMatchObject({ line: 'No graph set up', count: '' })
  })

  it('names what waits and what is under way on the tasks', () => {
    expect(rowOf({ openTasks: 14, waitingTasks: 2, underWayTasks: 3 }, 'tasks')).toMatchObject({
      line: '2 tasks waiting for you, 3 under way',
      count: '14 open',
      waiting: 2
    })
  })

  it('marks an unwritten blueprint as empty', () => {
    expect(rowOf({}, 'blueprint')).toMatchObject({ line: 'Not written yet', count: 'empty' })
    expect(rowOf({ hasBlueprint: true }, 'blueprint')).toMatchObject({ count: '' })
  })

  it('counts pages and components and carries the waiting changes', () => {
    expect(rowOf({ pages: 14, components: 2, pendingChanges: 3 }, 'knowledge')).toEqual({
      tab: 'knowledge',
      label: 'Knowledge',
      line: '14 pages and 2 components',
      count: '16',
      waiting: 3,
      attention: false
    })
  })

  it('reports a missing credential and abbreviates a long list of bindings', () => {
    const bindings = [
      { label: 'gitlab', hasCredential: true },
      { label: 'github', hasCredential: false },
      { label: 'jira', hasCredential: true }
    ]
    expect(rowOf({ bindings }, 'connections')).toMatchObject({
      line: 'gitlab, github and 1 more, 1 credential missing',
      count: '3',
      attention: true
    })
  })

  it('summarises the settings that decide how sessions behave', () => {
    expect(rowOf({ hasFolder: true, autoCommit: true, taskKey: 'RV' }, 'settings')?.line).toBe('Folder set, task key RV, auto-commit on')
  })
})
