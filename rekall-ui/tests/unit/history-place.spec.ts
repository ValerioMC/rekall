import { afterEach, describe, expect, it } from 'vitest'
import { namePlace, type PlaceCatalog, type PlaceName } from '@/common/shell/history-place'
import { asCompanyId, asDocumentId, asProjectComponentId, asProjectId, asProjectSectionId, asTaskId } from '@/model/branded'
import { router } from '@/router'
import { installSpeech, installVoice } from './features/voice/support'

const PROJECT_ID = asProjectId('p-vr')

const CATALOG: PlaceCatalog = {
  loaded: true,
  tasks: [
    { id: asTaskId('t-253'), code: 'RV-253', projectTitle: 'Rekall vR', companyName: 'VFORGE' },
    { id: asTaskId('t-250'), code: 'RV-250', projectTitle: 'Rekall vR', companyName: 'VFORGE' }
  ],
  projects: [{ id: PROJECT_ID, title: 'Rekall vR', companyName: 'VFORGE' }],
  companies: [{ id: asCompanyId('c-vf'), name: 'VFORGE' }],
  documents: [{ id: asDocumentId('n-1'), title: 'Trail findings' }],
  sectionsOf: (projectId) => (projectId === PROJECT_ID ? [{ id: asProjectSectionId('s-pan'), title: 'Panning diagram canvases' }] : []),
  componentsOf: (projectId) => (projectId === PROJECT_ID ? [{ id: asProjectComponentId('c-ui'), name: 'rekall-ui' }] : [])
}

function placeAt(path: string, catalog: PlaceCatalog = CATALOG, stored: PlaceName | null = null) {
  return namePlace(router.resolve(path), catalog, stored)
}

function titleAt(path: string): string {
  return placeAt(path).title
}

const SCREENS: ReadonlyArray<readonly [string, string]> = [
  ['/review', 'Review'],
  ['/review/claim-1', 'Review'],
  ['/review/knowledge', 'Review · Knowledge'],
  ['/projects', 'Projects'],
  ['/companies', 'Companies'],
  ['/companies/c-vf', 'Companies · VFORGE'],
  ['/connections', 'Connections'],
  ['/report', 'Time'],
  ['/provider-report', 'Provider tokens'],
  ['/calendar', 'Calendar'],
  ['/diagrams', 'Diagrams'],
  ['/exports', 'Exports'],
  ['/security', 'Security'],
  ['/claude', 'Claude files'],
  ['/principles', 'Principles'],
  ['/settings', 'Settings · Providers and models'],
  ['/settings/protections', 'Settings · Protections'],
  ['/settings/data', 'Settings · Backups'],
  ['/settings/help', 'Settings · Help'],
  ['/settings/help/steps', 'Settings · Help · Steps']
]

describe('naming a place of the trail', () => {
  afterEach(() => {
    delete window.rekallDesktop
  })

  it('names the four places of the journey', () => {
    const journey = [
      '/task/t-253/plan',
      '/projects/p-vr/knowledge/page/s-pan',
      '/settings/help',
      '/console?mode=tasks&task=t-250&pane=description'
    ].map((path) => placeAt(path))

    expect(journey.map((place) => place.title)).toEqual([
      'RV-253 · Plan',
      'Rekall vR · Knowledge · Panning diagram canvases',
      'Settings · Help',
      'RV-250 · Description'
    ])
    expect(journey.map((place) => place.context)).toEqual(['VFORGE / Rekall vR', 'VFORGE', null, 'VFORGE / Rekall vR'])
    expect(journey.map((place) => place.kind)).toEqual(['plan', 'knowledge', 'screen', 'task'])
  })

  it('names a console location by task code and pane, as its tab reads', () => {
    expect(titleAt('/console?mode=tasks&task=t-253&pane=steps')).toBe('RV-253 · Plan')
    expect(titleAt('/console?mode=tasks&task=t-253&pane=wrapup')).toBe('RV-253 · Wrapup')
    expect(titleAt('/console?mode=tasks&task=t-253&note=n-1')).toBe('RV-253 · Notes · Trail findings')
    expect(titleAt('/console?mode=tasks&task=t-253&pane=deviation&deviation=2')).toBe('RV-253 · Deviation of step 2')
    expect(titleAt('/console?mode=tasks&task=t-253&pane=terminal')).toBe('RV-253 · Terminal')
    expect(titleAt('/console?mode=tasks&task=t-253&pane=chat')).toBe('RV-253 · Chat')
    expect(titleAt('/console?mode=tasks&pane=chat&chat=term-1')).toBe('Chat')
  })

  it('names a task page by code and tab, a note by its title', () => {
    expect(titleAt('/task/t-253')).toBe('RV-253 · Description')
    expect(titleAt('/task/t-253/changes')).toBe('RV-253 · Changes')
    expect(titleAt('/task/t-253/notes/n-1')).toBe('RV-253 · Notes · Trail findings')
  })

  it('names a project page by project and tab, and the knowledge record it opens', () => {
    expect(titleAt('/projects/p-vr')).toBe('Rekall vR · Tasks')
    expect(titleAt('/projects/p-vr/blueprint')).toBe('Rekall vR · Blueprint')
    expect(titleAt('/projects/p-vr/knowledge/component/c-ui')).toBe('Rekall vR · Knowledge · rekall-ui')
    expect(titleAt('/summary/p-vr')).toBe('Rekall vR · Summary')
  })

  it.each([
    ['/places', 'Where to find it'],
    ['/changes', 'Changes'],
    ['/changes/change-1', 'Changes'],
    ['/changes/restructures/run-1', 'Changes'],
    ['', 'Panning diagram canvases']
  ])('names the Knowledge view at %s, the tab itself by the page it opens on', (path, view) => {
    expect(titleAt(`/projects/p-vr/knowledge${path}`)).toBe(`Rekall vR · Knowledge · ${view}`)
  })

  it('names the Knowledge tab alone while it has no page', () => {
    expect(placeAt('/projects/p-vr/knowledge', { ...CATALOG, sectionsOf: () => [] }).title).toBe('Rekall vR · Knowledge')
  })

  it('gives a task page the kind of its tab', () => {
    const kinds = ['', '/decisions', '/plan', '/changes', '/wrapup', '/notes/n-1', '/time', '/deviations'].map(
      (tab) => placeAt(`/task/t-253${tab}`).kind
    )

    expect(kinds).toEqual(['task', 'decision', 'plan', 'task', 'task', 'note', 'task', 'deviation'])
  })

  it('gives a console location the kind of its pane', () => {
    const kinds = ['pane=steps', 'note=n-1', 'pane=deviation&deviation=2', 'pane=wrapup', 'pane=terminal', 'pane=chat'].map(
      (pane) => placeAt(`/console?mode=tasks&task=t-253&${pane}`).kind
    )

    expect(kinds).toEqual(['plan', 'note', 'deviation', 'task', 'session', 'session'])
    expect(placeAt('/console?mode=tasks&pane=chat&chat=term-1').kind).toBe('session')
  })

  it('gives a project page the kind of its tab', () => {
    const kinds = ['/summary/p-vr', '/projects/p-vr', '/projects/p-vr/knowledge/page/s-pan', '/projects/p-vr/blueprint', '/projects/p-vr/diagrams'].map(
      (path) => placeAt(path).kind
    )

    expect(kinds).toEqual(['project', 'project', 'knowledge', 'knowledge', 'diagram'])
  })

  it('keeps the stored name of a knowledge record not loaded yet', () => {
    const stored: PlaceName = { title: 'Rekall vR · Knowledge · Old page', context: 'VFORGE', kind: 'project' }

    expect(placeAt('/projects/p-vr/knowledge/page/s-old', CATALOG, stored)).toEqual({ ...stored, gone: false })
  })

  it.each(SCREENS)('names the screen at %s', (path, title) => {
    const kind = path === '/diagrams' ? 'diagram' : path === '/review/knowledge' ? 'knowledge' : 'screen'
    expect(placeAt(path)).toEqual({ title, context: null, kind, gone: false })
  })

  it.each([
    ['dictates', installVoice],
    ['speaks', installSpeech]
  ])('names Talk and dictation by its title on a Mac that %s', (_what, install) => {
    install()

    expect(titleAt('/settings/talk')).toBe('Settings · Talk and dictation')
    expect(titleAt('/settings/voice')).toBe('Settings · Talk and dictation')
  })

  it('names Talk and dictation as the first section where the Mac neither dictates nor speaks', () => {
    expect(titleAt('/settings/talk')).toBe('Settings · Providers and models')
  })

  it('reads a deleted task by its stored name and marks it gone', () => {
    const stored: PlaceName = { title: 'RV-247 · Wrapup', context: 'VFORGE / Rekall vR', kind: 'task' }

    expect(placeAt('/task/t-247/wrapup', CATALOG, stored)).toEqual({ ...stored, gone: true })
  })

  it('does not call a task gone before the catalog has loaded', () => {
    const place = placeAt('/task/t-247/wrapup', { ...CATALOG, loaded: false, tasks: [] })

    expect(place).toEqual({ title: 'Task · Wrapup', context: null, kind: 'task', gone: false })
  })

  it('has a case for every named route of the router table', () => {
    const covered = new Set(['task', 'console', 'project-summary', 'project-detail', ...SCREENS.map(([path]) => router.resolve(path).name)])
    const named = router.getRoutes().flatMap((route) => (typeof route.name === 'string' ? [route.name] : []))

    expect(named.filter((name) => !covered.has(name))).toEqual([])
  })
})
