import { describe, expect, it } from 'vitest'
import { runChangeOfPage, runsOf, statusOfRun, trialCountOf, waitingCountOf } from '@/features/knowledge/lib/restructure-runs'
import { asKnowledgeRunId } from '@/model/branded'
import { pageRewrite, runChange, settled, waitingRunChange } from './knowledge-fixtures'

describe('the restructures of a project', () => {
  it('gathers the changes that share a run, waiting or decided, and leaves the others out', () => {
    const runs = runsOf({
      pending: [waitingRunChange('c-1', 'Setup'), pageRewrite('c-2', 'Contributing')],
      settled: [runChange('c-3', 'Deployment', 'ON_TRIAL'), settled('c-4')]
    })

    expect(runs).toHaveLength(1)
    expect(runs[0]?.changes.map((change) => change.id)).toEqual(['c-1', 'c-3'])
  })

  it('puts the latest restructure first and says only it can be reverted', () => {
    const older = runChange('c-1', 'Setup', 'KEPT', { runId: asKnowledgeRunId('old'), updatedAt: '2026-11-01T10:00:00Z' })
    const newer = runChange('c-2', 'Deployment', 'ON_TRIAL', { runId: asKnowledgeRunId('new'), updatedAt: '2026-11-20T10:00:00Z' })

    const runs = runsOf({ pending: [], settled: [older, newer] })

    expect(runs.map((run) => [run.id, run.isLatest])).toEqual([['new', true], ['old', false]])
  })

  it.each([
    [['WAITING', 'ON_TRIAL'], 'WAITING'],
    [['ON_TRIAL', 'KEPT'], 'ON_TRIAL'],
    [['KEPT', 'KEPT'], 'KEPT'],
    [['REVERTED', 'REVERTED'], 'REVERTED'],
    [['KEPT', 'REVERTED'], 'PARTLY_KEPT']
  ] as const)('reads %o as %s', (statuses, expected) => {
    const changes = statuses.map((status, index) => ({ ...runChange(`c-${index}`, 'Setup', status), stale: false }))

    expect(statusOfRun(changes)).toBe(expected)
  })

  it('counts what waits and what is on trial over every restructure', () => {
    const runs = runsOf({ pending: [waitingRunChange('c-1', 'Setup')], settled: [runChange('c-2', 'Deployment', 'ON_TRIAL')] })

    expect([waitingCountOf(runs), trialCountOf(runs)]).toEqual([1, 1])
  })

  it('finds the applied change that wrote a page, however its title is cased', () => {
    const runs = runsOf({ pending: [], settled: [runChange('c-1', 'Deployment', 'ON_TRIAL'), runChange('c-2', 'Setup', 'REVERTED')] })

    expect(runChangeOfPage(runs, 'DEPLOYMENT')?.id).toBe('c-1')
    expect(runChangeOfPage(runs, 'Setup')).toBeNull()
  })
})
