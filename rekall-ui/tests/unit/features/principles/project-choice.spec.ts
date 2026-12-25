import { describe, expect, it } from 'vitest'
import * as choosing from '@/features/principles/lib/project-choice'
import { winningLayers, type MapCell, type MapLayer } from '@/features/principles/lib/principle-map'
import type { PrincipleChoiceInput } from '@/features/principles/model/principles'
import { DIVIDE_ID, RUST_ID, SHELL_ID, VALUES_ID, principle, rust } from './principle-fixtures'

const nothing: PrincipleChoiceInput = { setIds: [], principleIds: [], leftOutIds: [] }

describe('project choice', () => {
  it('takes a set whole, dropping its picks and keeping others', () => {
    const next = choosing.takeWhole({ ...nothing, principleIds: [DIVIDE_ID, SHELL_ID] }, rust)

    expect(next).toEqual({ setIds: [RUST_ID], principleIds: [SHELL_ID], leftOutIds: [] })
  })

  it('narrows a whole set to what it gives today', () => {
    const whole = { setIds: [RUST_ID], principleIds: [], leftOutIds: [VALUES_ID] }

    expect(choosing.keepToday(whole, rust)).toEqual({ setIds: [], principleIds: [DIVIDE_ID], leftOutIds: [] })
  })

  it('stops using a set with everything chosen from it', () => {
    const whole = { setIds: [RUST_ID], principleIds: [SHELL_ID], leftOutIds: [VALUES_ID] }

    expect(choosing.stopUsing(whole, rust)).toEqual({ setIds: [], principleIds: [SHELL_ID], leftOutIds: [] })
  })

  it('leaves out of a whole set what is unticked, and takes it back', () => {
    const whole = choosing.takeWhole(nothing, rust)
    const without = choosing.tick(whole, rust, [VALUES_ID], false)

    expect(without.leftOutIds).toEqual([VALUES_ID])
    expect(choosing.tickedCount(without, rust)).toBe(1)
    expect(choosing.tick(without, rust, [VALUES_ID], true).leftOutIds).toEqual([])
  })

  it('picks and drops single principles of a set not taken whole', () => {
    const both = choosing.tick(nothing, rust, [DIVIDE_ID, VALUES_ID], true)

    expect(both.principleIds).toEqual([DIVIDE_ID, VALUES_ID])
    expect(choosing.useOfSource(both, rust)).toBe('chosen')
    expect(choosing.useOfSource(choosing.tick(both, rust, [DIVIDE_ID, VALUES_ID], false), rust)).toBe('none')
  })
})

function cell(id: string, kind: MapLayer['kind'], written: boolean, over?: string): MapCell {
  const principles = written ? [principle()] : []
  return { layer: { id, name: id, kind, group: '', closesGroup: false, principles, ...(over ? { over } : {}) }, principles }
}

describe('who wins on a topic', () => {
  const language = cell('rust', 'language', true)

  it('is the project’s own where anything else speaks', () => {
    expect(winningLayers([language, cell('own', 'own', true)])).toEqual(['own'])
    expect(winningLayers([cell('rust', 'language', false), cell('own', 'own', true)])).toEqual([])
  })

  it('is a framework over its language, unless a sibling speaks too', () => {
    const tauri = cell('tauri', 'framework', true, 'rust')

    expect(winningLayers([language, tauri])).toEqual(['tauri'])
    expect(winningLayers([language, tauri, cell('rest', 'framework', true, 'rust')])).toEqual([])
    expect(winningLayers([cell('rust', 'language', false), tauri])).toEqual([])
  })
})
