import { describe, expect, it } from 'vitest'
import { litSteps, returnedSteps } from '@/features/flow/lib/loop-emphasis'
import { readFlow } from '@/features/flow/lib/step-flow'
import type { TaskStep } from '@/features/steps/model/task-step'
import { releaseFlow } from './flow.fixtures'

function releaseWithSendBackAndBudget(): TaskStep[] {
  return releaseFlow().map((step) => {
    if (step.id === 'test') return { ...step, passes: [{ detailMarkdown: null, sentBackAt: '2026-10-01T10:00:00Z' }] }
    if (step.id === 'deploy') return { ...step, maxVisits: 2 }
    return step
  })
}

describe('the steps a departure from the plan lights', () => {
  it('lights both ends of a route that sent the work back', () => {
    const flow = readFlow(releaseFlow())

    expect([...returnedSteps(flow)].sort()).toEqual(['deploy', 'fix'])
    expect([...litSteps('returned', flow, [])].sort()).toEqual(['deploy', 'fix'])
  })

  it('lights the steps that were sent back', () => {
    const flow = readFlow(releaseWithSendBackAndBudget())

    expect([...litSteps('sent-back', flow, [])]).toEqual(['test'])
  })

  it('lights the steps a deviation names by their number on the checklist', () => {
    const flow = readFlow(releaseFlow())

    expect([...litSteps('deviation', flow, [2, 4])]).toEqual(['deploy', 'fix'])
  })

  it('lights the steps whose visit budget is spent', () => {
    const flow = readFlow(releaseWithSendBackAndBudget())

    expect([...litSteps('budget', flow, [])]).toEqual(['deploy'])
  })

  it('lights nothing on a flow that never went back', () => {
    const flow = readFlow(releaseFlow().filter((step) => step.id !== 'fix'))

    expect(flow.returns).toBe(0)
    expect(returnedSteps(flow).size).toBe(0)
  })
})
