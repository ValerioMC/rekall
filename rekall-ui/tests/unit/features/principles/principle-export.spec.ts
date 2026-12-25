import { describe, expect, it } from 'vitest'
import { exportedCount, exportLines, leftOutNote } from '@/features/principles/lib/principle-export'
import { languagesOf } from '@/features/principles/lib/principle-library'
import type { PrincipleChoiceInput } from '@/features/principles/model/principles'
import { DIVIDE_ID, library, RUST_ID, TAURI_ID, VALUES_ID } from './principle-fixtures'

const nothing: PrincipleChoiceInput = { setIds: [], principleIds: [], leftOutIds: [] }
const languages = languagesOf(library)

describe('what a principles file will hold', () => {
  it('holds a whole language with what is left out, its framework and the own principles', () => {
    const lines = exportLines(languages, { setIds: [RUST_ID, TAURI_ID], principleIds: [], leftOutIds: [VALUES_ID] }, 4, 'Vega')

    expect(lines.map((line) => [line.name, line.under, line.words, line.count])).toEqual([
      ['Rust', false, 'whole, 1 left out', 2],
      ['Tauri', true, 'whole', 1],
      ['Vega’s own', false, '', 4]
    ])
    expect(exportedCount(lines)).toBe(7)
    expect(leftOutNote(lines)).toBe('The one left out goes too, marked as left out. No other project is named.')
  })

  it('holds only the chosen principles of a language not taken whole', () => {
    const lines = exportLines(languages, { ...nothing, principleIds: [DIVIDE_ID] }, 0, 'Vega')

    expect(lines).toMatchObject([{ name: 'Rust', words: 'chosen, 1 of 2', count: 1 }])
    expect(leftOutNote(lines)).toBe('No other project is named.')
  })

  it('holds nothing for a project that follows nothing', () => {
    expect(exportLines(languages, nothing, 0, 'Vega')).toEqual([])
  })
})
