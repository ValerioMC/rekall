import { describe, expect, it } from 'vitest'
import { relocateMovedTasks } from '@/features/workingset/lib/relocate-moved-tasks'
import type { ProjectId, TaskId } from '@/model/branded'
import { open, task } from './fixtures'

const VEGA = 'vega' as ProjectId
const ATLAS = 'atlas' as ProjectId
const T1 = 't1' as TaskId
const T2 = 't2' as TaskId

describe('relocating moved tasks in the working set', () => {
  it('answers null while every open and remembered task still belongs to its project', () => {
    const unchanged = relocateMovedTasks(
      {
        openTasks: [open('t1', 'vega')],
        places: [{ projectId: VEGA, taskId: T1 }],
        currentPlace: { projectId: VEGA, taskId: T1 },
        previousPlace: null
      },
      [task('t1', 'vega')]
    )

    expect(unchanged).toBeNull()
  })

  it('moves the open entry to the new project and lands the former project on its neighbour open task', () => {
    const relocated = relocateMovedTasks(
      {
        openTasks: [open('t1', 'vega'), open('t2', 'vega')],
        places: [{ projectId: VEGA, taskId: T1 }],
        currentPlace: { projectId: VEGA, taskId: T1 },
        previousPlace: { projectId: VEGA, taskId: T1 }
      },
      [task('t1', 'atlas'), task('t2', 'vega')]
    )

    expect(relocated).toEqual({
      openTasks: [open('t1', 'atlas'), open('t2', 'vega')],
      places: [{ projectId: VEGA, taskId: T2 }],
      currentPlace: { projectId: ATLAS, taskId: T1 },
      previousPlace: { projectId: ATLAS, taskId: T1 }
    })
  })

  it('lands the former project on its task list when the moved task was its only open one', () => {
    const relocated = relocateMovedTasks(
      {
        openTasks: [open('t1', 'vega')],
        places: [{ projectId: VEGA, taskId: T1 }],
        currentPlace: null,
        previousPlace: null
      },
      [task('t1', 'atlas')]
    )

    expect(relocated?.places).toEqual([{ projectId: VEGA, taskId: null }])
  })
})
