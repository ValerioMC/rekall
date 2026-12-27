import { describe, expect, it } from 'vitest'
import { periodRange } from '@/features/time/lib/period'
import { buildTimeReport, reportAsMarkdown } from '@/features/time/lib/time-report'
import type { Company, Task } from '@/features/catalog/model/catalog'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TimeEntry } from '@/features/time/model/time-entry'
import type { CompanyId, ProjectId, TaskId, TaskStepId, TimeEntryId } from '@/model/branded'

/**
 * The regrouping the report page is: sessions in, one client's week out. Every rule worth
 * getting wrong is here — which day a session counts on, what an open one is worth, and what a
 * filter of nothing means.
 */
const acme = 'c1' as CompanyId
const globex = 'c2' as CompanyId
const vega = 'p1' as ProjectId
const beacon = 'p2' as ProjectId
const builder = 't1' as TaskId
const retry = 't2' as TaskId
const signal = 't3' as TaskId

const companies: Company[] = [
  { id: acme, name: 'acme', description: null, logoImageVersion: null, projectCount: 1, taskCount: 2, updatedAt: '' },
  { id: globex, name: 'globex', description: null, logoImageVersion: null, projectCount: 1, taskCount: 1, updatedAt: '' }
]

function task(id: TaskId, title: string, projectId: ProjectId, companyName: string): Task {
  return {
    id,
    code: title.toLowerCase().replace(/ /g, '-'),
    label: title.toLowerCase().replace(/ /g, '-'),
    title,
    status: 'IN_PROGRESS',
    description: null,
    projectId,
    projectLabel: projectId === vega ? 'vega' : 'beacon',
    projectTitle: projectId === vega ? 'Vega Platform' : 'Beacon',
    companyName,
    projectRepoFolder: null, projectLivePreview: false,
    documentCount: 0,
    stepCount: 0,
    stepsDone: 0, draftStepCount: 0,
    hasWrapup: false,
    reviewState: 'OPEN',
    reviewActive: true,
    claimedAt: null,
    acceptedAt: null,
    tagId: null,
    tagName: null,
    tagIcon: null,
    tagColor: null,
    graphLaidAt: null,
    releaseSkipped: false,
    kind: 'TASK',
    epicId: null, quick: false, autoAccepted: false, dependsOn: [], trackerIssueKey: null, trackerIssueUrl: null, trackerSyncError: null, trackerContentSynced: true, pullRequestNumber: null, pullRequestUrl: null, pullRequestFailure: null, pullRequestMergedAt: null,
    anchor: `project:${projectId === vega ? 'vega' : 'beacon'} task:${title.toLowerCase().replace(/ /g, '-')}`,
    updatedAt: ''
  }
}

const tasks: Task[] = [
  task(builder, 'Report builder', vega, 'acme'),
  task(retry, 'Retry policy', vega, 'acme'),
  task(signal, 'Signal ingest', beacon, 'globex')
]

let nextId = 0

/** A session on one local day, given in hours so the arithmetic is readable. */
function session(taskId: TaskId, day: Date, hours: number, open = false): TimeEntry {
  const started = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0)
  const stopped = new Date(started.getTime() + hours * 3600 * 1000)
  const known = tasks.find((candidate) => candidate.id === taskId)!
  return {
    id: `te${nextId++}` as TimeEntryId,
    taskId,
    taskCode: known.label,
    taskTitle: known.title,
    projectLabel: known.projectLabel,
    anchor: known.anchor,
    startedAt: started.toISOString(),
    stoppedAt: open ? null : stopped.toISOString(),
    createdAt: started.toISOString(),
    updatedAt: started.toISOString()
  }
}

let nextStep = 0

/** One checklist row, ticked at a moment or still open. */
function step(taskId: TaskId, title: string, doneAt: Date | null): TaskStep {
  return {
    id: `st${nextStep++}` as TaskStepId,
    taskId,
    title,
    guideMarkdown: null,
    bodyMarkdown: null,
    state: doneAt !== null ? 'DONE' : 'OPEN',
    done: doneAt !== null,
    runningAt: null,
    claimedAt: null,
    doneAt: doneAt?.toISOString() ?? null,
    position: nextStep,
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
}

// The week of Monday 31 August 2026.
const monday = new Date(2026, 7, 31)
const wednesday = new Date(2026, 8, 2)
const range = periodRange('week', wednesday)
const now = new Date(2026, 8, 2, 12, 0).getTime()

describe('buildTimeReport', () => {
  it('groups a week by company, then project, then task, biggest first', () => {
    const report = buildTimeReport(
      [
        session(builder, monday, 2),
        session(builder, wednesday, 1),
        session(retry, wednesday, 4),
        session(signal, monday, 3)
      ],
      tasks,
      [],
      companies,
      range,
      now
    )

    expect(report.totalSeconds).toBe(10 * 3600)
    expect(report.companies.map((company) => company.name)).toEqual(['acme', 'globex'])

    const [first] = report.companies
    expect(first!.totalSeconds).toBe(7 * 3600)
    expect(first!.share).toBeCloseTo(0.7)
    expect(first!.projects[0]!.tasks.map((row) => row.title)).toEqual([
      'Retry policy',
      'Report builder'
    ])
  })

  it('counts a session on the day it started, and spreads a task across the days it ran', () => {
    const report = buildTimeReport(
      [session(builder, monday, 2), session(builder, wednesday, 1)],
      tasks,
      [],
      companies,
      range,
      now
    )

    const row = report.companies[0]!.projects[0]!.tasks[0]!
    expect(row.totalSeconds).toBe(3 * 3600)
    expect(row.perDaySeconds[0]).toBe(2 * 3600)
    expect(row.perDaySeconds[2]).toBe(3600)
    expect(row.perDaySeconds[1]).toBe(0)
    expect(report.days[0]!.totalSeconds).toBe(2 * 3600)
    expect(report.busiestDay?.totalSeconds).toBe(2 * 3600)
  })

  it('counts a session still running up to now, and says that it is', () => {
    // Opened at 09:00, read at 12:00.
    const report = buildTimeReport(
      [session(builder, wednesday, 0, true)],
      tasks,
      [],
      companies,
      range,
      now
    )

    const row = report.companies[0]!.projects[0]!.tasks[0]!
    expect(row.totalSeconds).toBe(3 * 3600)
    expect(row.isRunning).toBe(true)
  })

  it('leaves out what falls outside the period', () => {
    const lastWeek = new Date(2026, 7, 24)

    const report = buildTimeReport([session(builder, lastWeek, 5)], tasks, [], companies, range, now)

    expect(report.totalSeconds).toBe(0)
    expect(report.companies).toEqual([])
  })

  it('lists the steps closed inside the period, oldest first, and counts the rest', () => {
    const lastWeek = new Date(2026, 7, 24, 10, 0)

    const report = buildTimeReport(
      [session(builder, monday, 2)],
      tasks,
      [
        step(builder, 'Group the sessions', new Date(2026, 8, 2, 16, 0)),
        step(builder, 'Draw the ridge', new Date(2026, 7, 31, 11, 0)),
        step(builder, 'Ship the export', null),
        step(builder, 'Pick the period', lastWeek),
        // Another task's checklist, to prove a row only carries its own.
        step(retry, 'Back off twice', new Date(2026, 8, 1, 9, 0))
      ],
      companies,
      range,
      now
    )

    const row = report.companies[0]!.projects[0]!.tasks[0]!
    expect(row.title).toBe('Report builder')
    expect(row.closedSteps.map((closed) => closed.title)).toEqual([
      'Draw the ridge',
      'Group the sessions'
    ])
    expect(row.openStepCount).toBe(1)
    expect(row.doneElsewhereCount).toBe(1)
    expect(report.closedStepCount).toBe(2)
  })

  it('counts a step ticked before the column existed as done somewhere else', () => {
    const report = buildTimeReport(
      [session(builder, monday, 2)],
      tasks,
      [{ ...step(builder, 'Ticked long ago', null), done: true }],
      companies,
      range,
      now
    )

    const row = report.companies[0]!.projects[0]!.tasks[0]!
    expect(row.closedSteps).toEqual([])
    expect(row.openStepCount).toBe(0)
    expect(row.doneElsewhereCount).toBe(1)
  })

  it('leaves out the companies excluded', () => {
    const entries = [session(builder, monday, 2), session(signal, monday, 3)]

    const everything = buildTimeReport(entries, tasks, [], companies, range, now)
    const onlyGlobex = buildTimeReport(entries, tasks, [], companies, range, now, new Set([acme]))

    expect(everything.companies).toHaveLength(2)
    expect(onlyGlobex.companies.map((company) => company.name)).toEqual(['globex'])
    expect(onlyGlobex.totalSeconds).toBe(3 * 3600)
    // The share is of what is shown, so a filtered report still adds up to a whole.
    expect(onlyGlobex.companies[0]!.share).toBe(1)
  })
})

describe('reportAsMarkdown', () => {
  it('carries the anchor of every task, so a line read back can be loaded again', () => {
    const report = buildTimeReport([session(builder, monday, 2)], tasks, [], companies, range, now)

    const markdown = reportAsMarkdown(report, range)

    expect(markdown.startsWith(`# Week of ${range.label}`)).toBe(true)
    expect(markdown).toContain('## acme · 2h')
    expect(markdown).toContain('- **2h** Report builder · `project:vega task:report-builder`')
  })

  it('writes the steps closed under the task they belong to, and what it has left', () => {
    const report = buildTimeReport(
      [session(builder, monday, 2)],
      tasks,
      [
        step(builder, 'Draw the ridge', new Date(2026, 7, 31, 11, 0)),
        step(builder, 'Ship the export', null)
      ],
      companies,
      range,
      now
    )

    const markdown = reportAsMarkdown(report, range)

    expect(markdown).toContain('across 1 task, closing 1 step.')
    expect(markdown).toContain('  - [x] Draw the ridge · ')
    expect(markdown).toContain('  - _1 step still open_')
  })

  it('says so plainly when there is nothing in the period', () => {
    const report = buildTimeReport([], tasks, [], companies, range, now)

    expect(reportAsMarkdown(report, range)).toContain('Nothing was tracked in this period.')
  })
})
