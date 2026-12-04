import { describe, expect, it } from 'vitest'
import { conversionLosses, conversionMigration, type EpicConversion } from '@/features/catalog/model/epic-conversion'
import type { TaskId } from '@/model/branded'

const nothingToLose: EpicConversion = {
  taskId: 't1' as TaskId,
  steps: 0,
  stepsDone: 0,
  stepsClaimed: 0,
  routes: 0,
  hasWrapup: false,
  commits: 0,
  stepCommits: 0,
  deviations: 0,
  waitsFor: 0,
  neededBy: 0,
  skills: 0,
  hasPullRequest: false,
  epicCode: null,
  epicTitle: null,
  queued: false
}

describe('what turning a task into an epic deletes', () => {
  it('lists nothing for a task that holds only what an epic holds', () => {
    expect(conversionLosses(nothingToLose)).toEqual([])
  })

  it('counts each part the task has that an epic cannot hold', () => {
    const losses = conversionLosses({
      ...nothingToLose,
      routes: 4,
      hasWrapup: true,
      commits: 3,
      deviations: 1,
      waitsFor: 2,
      neededBy: 1,
      epicCode: 'RK-3',
      epicTitle: 'Platform hardening'
    })

    expect(losses.map((loss) => [loss.key, loss.count])).toEqual([
      ['routes', 4],
      ['wrapup', 1],
      ['commits', 3],
      ['deviations', 1],
      ['dependencies', 3],
      ['epic', 1]
    ])
    expect(losses[0]!.detail).toBe('4 routes between the steps; the tasks keep no flow')
    expect(losses[4]!.detail).toBe('waits for 2 tasks; 1 task waits for it')
    expect(losses[5]!.detail).toBe('Leaves Platform hardening; an epic belongs to none')
  })

  it('does not delete the steps or the commits logged on them', () => {
    const losses = conversionLosses({ ...nothingToLose, steps: 3, stepsDone: 1, stepsClaimed: 1, commits: 3, stepCommits: 3 })

    expect(losses).toEqual([])
  })

  it('deletes only the commits logged on the task itself', () => {
    const losses = conversionLosses({ ...nothingToLose, steps: 3, commits: 3, stepCommits: 2 })

    expect(losses.map((loss) => [loss.key, loss.count])).toEqual([['commits', 1]])
  })
})

describe('what turning a task into an epic moves to child tasks', () => {
  it('has nothing to move for a task without steps', () => {
    expect(conversionMigration(nothingToLose)).toBeNull()
  })

  it('counts claimed and approved steps as Done and the rest as In progress', () => {
    const migration = conversionMigration({ ...nothingToLose, steps: 5, stepsDone: 1, stepsClaimed: 2, stepCommits: 4 })

    expect(migration).toEqual({ tasks: 5, done: 3, inProgress: 2, movedCommits: 4 })
  })
})
