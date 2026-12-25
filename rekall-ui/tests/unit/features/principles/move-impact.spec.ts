import { describe, expect, it } from 'vitest'
import { leftOutLines, moveImpact, receiversOf } from '@/features/principles/lib/move-impact'
import { changesOf } from '@/features/principles/lib/principle-changes'
import {
  ERRORS_ID,
  MODULES_ID,
  ORION_ID,
  TAURI_ID,
  VEGA_ID,
  orionChosen,
  principle,
  set,
  tauri,
  vegaWhole
} from './principle-fixtures'

const from = set({ usedBy: [vegaWhole, orionChosen] })
const divide = principle({ usedBy: [vegaWhole, orionChosen] })

describe('what a move changes for projects', () => {
  it('stops for a project that takes the old place whole and not the new one, and a picker keeps it', () => {
    expect(moveImpact(divide, from, tauri).map((line) => [line.projectTitle, line.outcome])).toEqual([
      ['Vega', 'stops'],
      ['Orion', 'keeps']
    ])
  })

  it('keeps for a project that takes both whole and starts for one that only takes the new place', () => {
    const to = set({
      id: TAURI_ID,
      name: 'Tauri',
      usedBy: [vegaWhole, { projectId: ORION_ID, projectTitle: 'Orion', adoptsSet: true }]
    })

    expect(moveImpact(principle({ usedBy: [vegaWhole] }), from, to).map((line) => line.outcome)).toEqual([
      'keeps',
      'starts'
    ])
  })

  it('does not start for a project that leaves it out', () => {
    const to = set({ id: TAURI_ID, name: 'Tauri', usedBy: [vegaWhole] })

    expect(moveImpact(principle({ leftOutBy: [vegaWhole] }), from, to)).toEqual([])
  })

  it('names who receives a principle, and who leaves it out', () => {
    expect(receiversOf(from, divide).map((line) => line.why)).toEqual(['takes Rust whole', 'picked it'])
    expect(receiversOf(from, null).map((line) => line.projectId)).toEqual([VEGA_ID])
    expect(leftOutLines(from, principle({ leftOutBy: [vegaWhole] }))[0]?.why).toBe('takes Rust whole, leaves it out')
  })

  it('sends only what a save changes', () => {
    const draft = { title: divide.title, bodyMarkdown: divide.bodyMarkdown, setId: from.id, topicId: MODULES_ID }

    expect(changesOf(divide, from.id, draft)).toEqual({})
    expect(changesOf(divide, from.id, { ...draft, topicId: ERRORS_ID, setId: TAURI_ID })).toEqual({
      topicId: ERRORS_ID,
      setId: TAURI_ID
    })
  })
})
