import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import type { DOMWrapper, VueWrapper } from '@vue/test-utils'
import TimePage from '@/features/time/components/TimePage.vue'
import { dateStepTransition } from '@/features/time/lib/date-transition'
import { router } from '@/router'
import { useConsoleStore } from '@/stores/console.store'
import { mountWithHeaderChrome } from '../../support/mountWithHeaderChrome'
import type { Company, Task } from '@/features/catalog/model/catalog'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TimeEntry } from '@/features/time/model/time-entry'
import type { CompanyId, ProjectId, TaskId, TaskStepId, TimeEntryId } from '@/model/branded'

/**
 * Time as a screen: the stretch it opens on, what the month picker and the company ticks do to it,
 * its calendar and its day. The arithmetic is `time-report.spec`; this is the reading of it.
 */
vi.mock('@/composables/useConsoleLiveUpdates', () => ({ useConsoleLiveUpdates: () => undefined }))
vi.mock('@/components/console/ConsoleHeader.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/features/catalog/api/catalog.api', () => ({
  fetchCompanies: vi.fn(async () => []),
  fetchProjects: vi.fn(async () => []),
  fetchTasks: vi.fn(async () => []),
  fetchTags: vi.fn(async () => []),
  createTag: vi.fn(),
  updateTag: vi.fn(),
  deleteTag: vi.fn(),
  createCompany: vi.fn(),
  updateCompany: vi.fn(),
  deleteCompany: vi.fn(),
  createProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
  createTask: vi.fn(),
  updateTask: vi.fn(),
  deleteTask: vi.fn()
}))
vi.mock('@/features/notes/api/documents.api', () => ({ fetchAllDocuments: vi.fn(async () => []) }))
vi.mock('@/features/wrapup/api/wrapups.api', () => ({ fetchWrapups: vi.fn(async () => []) }))
vi.mock('@/features/steps/api/steps.api', () => ({ fetchSteps: vi.fn(async () => []) }))
vi.mock('@/features/time/api/time-entries.api', () => ({ fetchTimeEntries: vi.fn(async () => []) }))

const acme = 'c1' as CompanyId
const globex = 'c2' as CompanyId
const vega = 'p1' as ProjectId
const beacon = 'p2' as ProjectId
const builder = 't1' as TaskId
const signal = 't2' as TaskId

// A Wednesday, with the week it belongs to running from Monday 31 August.
const TODAY = new Date(2026, 8, 2, 12, 0)

const companies: Company[] = [
  { id: acme, name: 'acme', description: null, logoImageVersion: null, projectCount: 1, taskCount: 1, updatedAt: '' },
  { id: globex, name: 'globex', description: null, logoImageVersion: null, projectCount: 1, taskCount: 1, updatedAt: '' }
]

const tasks: Task[] = [
  {
    id: builder, code: 'report-builder', label: 'report-builder', title: 'Report builder', status: 'IN_PROGRESS',
    description: null, projectId: vega, projectLabel: 'vega', projectTitle: 'Vega Platform',
    companyName: 'acme', projectRepoFolder: null, projectLivePreview: false, documentCount: 0, stepCount: 0, stepsDone: 0, draftStepCount: 0, hasWrapup: false, reviewState: 'OPEN', reviewActive: true, claimedAt: null, acceptedAt: null,
    tagId: null, tagName: null, tagIcon: null, tagColor: null, graphLaidAt: null, releaseSkipped: false,
    kind: 'TASK',
    epicId: null, quick: false, autoAccepted: false, dependsOn: [], trackerIssueKey: null, trackerIssueUrl: null, trackerSyncError: null, trackerContentSynced: true, pullRequestNumber: null, pullRequestUrl: null, pullRequestFailure: null, pullRequestMergedAt: null,
    anchor: 'project:vega task:report-builder', updatedAt: ''
  },
  {
    id: signal, code: 'signal-ingest', label: 'signal-ingest', title: 'Signal ingest', status: 'TODO',
    description: null, projectId: beacon, projectLabel: 'beacon', projectTitle: 'Beacon',
    companyName: 'globex', projectRepoFolder: null, projectLivePreview: false, documentCount: 0, stepCount: 0, stepsDone: 0, draftStepCount: 0, hasWrapup: false, reviewState: 'OPEN', reviewActive: true, claimedAt: null, acceptedAt: null,
    tagId: null, tagName: null, tagIcon: null, tagColor: null, graphLaidAt: null, releaseSkipped: false,
    kind: 'TASK',
    epicId: null, quick: false, autoAccepted: false, dependsOn: [], trackerIssueKey: null, trackerIssueUrl: null, trackerSyncError: null, trackerContentSynced: true, pullRequestNumber: null, pullRequestUrl: null, pullRequestFailure: null, pullRequestMergedAt: null,
    anchor: 'project:beacon task:signal-ingest', updatedAt: ''
  }
]

function session(id: string, taskId: TaskId, day: number, hours: number): TimeEntry {
  const started = new Date(2026, 8, day, 9, 0)
  const task = tasks.find((candidate) => candidate.id === taskId)!
  return {
    id: id as TimeEntryId,
    taskId,
    taskCode: task.label,
    taskTitle: task.title,
    projectLabel: task.projectLabel,
    anchor: task.anchor,
    startedAt: started.toISOString(),
    stoppedAt: new Date(started.getTime() + hours * 3600 * 1000).toISOString(),
    createdAt: started.toISOString(),
    updatedAt: started.toISOString()
  }
}

/** The checklist of the report builder: one step ticked in the week, one still open. */
const steps: TaskStep[] = [
  {
    id: 's1' as TaskStepId,
    taskId: builder,
    title: 'Group the sessions by company',
    guideMarkdown: null,
    bodyMarkdown: null,
    state: 'DONE',
    done: true,
    runningAt: null,
    claimedAt: null,
    doneAt: new Date(2026, 8, 1, 17, 0).toISOString(),
    position: 0,
    flowX: null,
    flowY: null,
    maxVisits: null,
    startsSession: false, principles: [],
    sessionProvider: null,
    connectionId: null,
    passes: [],
    links: [],
    visits: [],
    createdAt: '',
    updatedAt: ''
  },
  {
    id: 's2' as TaskStepId,
    taskId: builder,
    title: 'Ship the markdown export',
    guideMarkdown: null,
    bodyMarkdown: null,
    state: 'OPEN',
    done: false,
    runningAt: null,
    claimedAt: null,
    doneAt: null,
    position: 1,
    flowX: null,
    flowY: null,
    maxVisits: null,
    startsSession: false, principles: [],
    sessionProvider: null,
    connectionId: null,
    passes: [],
    links: [],
    visits: [],
    createdAt: '',
    updatedAt: ''
  }
]

/** Typed with its argument, so the assertion below reads the text that was copied. */
const writeText = vi.fn(async (text: string) => void text)

function companyTick(wrapper: VueWrapper, name: string) {
  const row = wrapper
    .findAll('[data-testid="time-company"]')
    .find((candidate) => candidate.text().includes(name))
  if (!row) throw new Error(`No company ${name}`)
  return row.get('input')
}

function figure(wrapper: VueWrapper, label: string): string {
  const named = wrapper
    .findAll('[data-testid="figure-strip"] > div')
    .find((candidate) => candidate.get('dt').text() === label)
  if (!named) throw new Error(`No figure ${label}`)
  return named.get('dd').text()
}

function taskRowFor(wrapper: VueWrapper, title: string): DOMWrapper<Element> {
  const row = wrapper
    .findAll('[data-testid="report-task"]')
    .find((candidate) => candidate.text().includes(title))
  if (!row) throw new Error(`No row for ${title}`)
  return row
}

async function mountReport(path = '/report') {
  setActivePinia(createPinia())
  const store = useConsoleStore()
  store.isLoading = false
  store.companies = companies
  store.tasks = tasks
  // 2h on Tuesday for acme, 3h on Wednesday for globex.
  store.timeEntries = [session('te1', builder, 1, 2), session('te2', signal, 2, 3)]
  store.steps = steps
  await router.push(path)
  const wrapper = mountWithHeaderChrome(TimePage, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

describe('the Time screen', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(TODAY)
    writeText.mockClear()
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens the report on the week in progress, totalled across every company', async () => {
    const wrapper = await mountReport()

    expect(wrapper.get('[data-testid="pane-title"]').text()).toBe('31/08/2026 – 06/09/2026')
    expect(figure(wrapper, 'Tracked')).toBe('5h')
    expect(figure(wrapper, 'Days worked')).toBe('2')
    expect(figure(wrapper, 'Busiest day')).toBe('3h')
    expect(wrapper.findAll('[data-testid="report-company"]')).toHaveLength(2)
    expect(wrapper.findAll('[data-testid="report-task"]')).toHaveLength(2)
    expect(wrapper.findAll('[data-testid="ridge-column"]')).toHaveLength(7)
  })

  it('heads its tree with Hours, in view, and the provider tokens beside it', async () => {
    const wrapper = await mountReport()

    expect(wrapper.get('[data-testid="time-hours-node"]').attributes('aria-current')).toBe('page')
    expect(wrapper.get('[data-testid="time-tokens-node"]').attributes('href')).toBe('/provider-report')
  })

  it('scrolls its pane when it is taller than the window', async () => {
    const wrapper = await mountReport()

    expect(wrapper.get('main').classes()).toContain('page-scroll')
  })

  it('leaves out a company that is unticked, and keeps it listed with its time', async () => {
    const wrapper = await mountReport()

    await companyTick(wrapper, 'acme').setValue(false)

    expect(figure(wrapper, 'Tracked')).toBe('3h')
    expect(wrapper.findAll('[data-testid="report-company"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="time-company"]')[0]!.text()).toContain('2h')
  })

  it('shows nothing when every company is unticked', async () => {
    const wrapper = await mountReport()

    await companyTick(wrapper, 'acme').setValue(false)
    await companyTick(wrapper, 'globex').setValue(false)

    expect(figure(wrapper, 'Tracked')).toBe('0m')
    expect(wrapper.find('[data-testid="time-empty"]').exists()).toBe(true)
  })

  it('moves to the week picked in the month and says plainly that nothing was tracked in it', async () => {
    const wrapper = await mountReport()

    await wrapper.findAll('[data-testid="month-week"]')[2]!.trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="pane-title"]').text()).toBe('14/09/2026 – 20/09/2026')
    expect(wrapper.get('[data-testid="time-empty"]').text()).toContain('Nothing tracked')

    await wrapper.get('[data-testid="month-today"]').trigger('click')
    await flushPromises()
    expect(figure(wrapper, 'Tracked')).toBe('5h')
  })

  it('reframes the report as the month named in the picker', async () => {
    const wrapper = await mountReport()

    await wrapper.get('[data-testid="month-name"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="pane-title"]').text()).toBe('September 2026')
    expect(wrapper.findAll('[data-testid="ridge-column"]')).toHaveLength(30)
  })

  it('switches to the calendar of the same month, with a total beside each week', async () => {
    const wrapper = await mountReport()

    await wrapper.get('[data-testid="segment-calendar"]').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('calendar')
    expect(wrapper.findAll('[data-testid="calendar-day-cell"]')).toHaveLength(42)
    expect(wrapper.findAll('[data-testid="calendar-week-total"]')[0]!.text()).toBe('5h')
  })

  it('opens a day from its bar, and walks to the days around it', async () => {
    const wrapper = await mountReport()

    await wrapper.findAll('[data-testid="ridge-column"]')[1]!.trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="pane-title"]').text()).toBe('Tuesday 1 September')
    expect(wrapper.get('[data-testid="day-total"]').text()).toBe('2h')
    expect(wrapper.get('[data-testid="day-task"]').text()).toContain('Report builder')

    await wrapper.get('[data-testid="day-next"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="day-task"]').text()).toContain('Signal ingest')

    await wrapper.get('[data-testid="day-previous"]').trigger('click')
    await wrapper.get('[data-testid="day-week"]').trigger('click')
    await flushPromises()
    expect(figure(wrapper, 'Tracked')).toBe('5h')
  })

  it('opens the task row on the steps it closed, and says what it has left', async () => {
    const wrapper = await mountReport()

    const reportBuilder = taskRowFor(wrapper, 'Report builder')
    expect(reportBuilder.get('[data-testid="report-step"]').text()).toContain('Group the sessions by company')
    expect(reportBuilder.get('[data-testid="report-step-footnote"]').text()).toBe('1 step still open')

    const signalIngest = taskRowFor(wrapper, 'Signal ingest')
    expect(signalIngest.find('[data-testid="report-task-steps"]').exists()).toBe(false)
  })

  it('folds every checklist away, and one row back open against it', async () => {
    const wrapper = await mountReport()

    await wrapper.get('[data-testid="report-steps-toggle"]').trigger('click')

    expect(wrapper.findAll('[data-testid="report-step"]')).toHaveLength(0)

    await wrapper.get('[data-testid="report-steps-toggle-task"]').trigger('click')

    expect(wrapper.findAll('[data-testid="report-step"]')).toHaveLength(1)
  })

  it('hands the report over as markdown, anchors and all', async () => {
    const wrapper = await mountReport()

    await wrapper.get('[data-testid="report-copy"]').trigger('click')
    await flushPromises()

    const markdown = writeText.mock.calls[0]![0]
    expect(markdown).toContain('## acme · 2h')
    expect(markdown).toContain('`project:beacon task:signal-ingest`')
    expect(markdown).toContain('  - [x] Group the sessions by company · ')
  })

  it('keeps the report body mounted when toggling a company filter, and preserves day controls while stepping days', async () => {
    const wrapper = await mountReport()
    const bodyBefore = wrapper.get('[data-testid="time-report-body"]').element

    await companyTick(wrapper, 'acme').setValue(false)
    expect(wrapper.get('[data-testid="time-report-body"]').element).toBe(bodyBefore)

    await wrapper.findAll('[data-testid="ridge-column"]')[1]!.trigger('click')
    await flushPromises()
    const nextButton = wrapper.get('[data-testid="day-next"]').element

    await wrapper.get('[data-testid="day-next"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="day-next"]').element).toBe(nextButton)
    expect(wrapper.get('[data-testid="day-task"]').text()).toContain('Signal ingest')
  })

  it('uses directional date-step cues only for adjacent days, weeks and months', () => {
    expect(dateStepTransition('day', new Date(2026, 8, 1), new Date(2026, 8, 2))).toBe('date-step-next')
    expect(dateStepTransition('day', new Date(2026, 8, 2), new Date(2026, 8, 1))).toBe('date-step-prev')
    expect(dateStepTransition('day', new Date(2026, 8, 1), new Date(2026, 8, 5))).toBe('route-pane')
    expect(dateStepTransition('month', new Date(2026, 8, 1), new Date(2026, 9, 1))).toBe('date-step-next')
    expect(dateStepTransition('month', new Date(2026, 8, 1), new Date(2026, 7, 1))).toBe('date-step-prev')
    expect(dateStepTransition('month', new Date(2026, 8, 1), new Date(2026, 11, 1))).toBe('route-pane')
    expect(dateStepTransition('week', new Date(2026, 7, 31), new Date(2026, 8, 7))).toBe('date-step-next')
  })
})
