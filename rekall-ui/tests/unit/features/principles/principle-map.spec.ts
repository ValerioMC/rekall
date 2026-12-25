import { describe, expect, it } from 'vitest'
import { languageLayers } from '@/features/principles/lib/language-layers'
import { findPrinciples, markRuns } from '@/features/principles/lib/principle-find'
import { coverageOf, languagesOf, libraryTotals, useMarksOf } from '@/features/principles/lib/principle-library'
import { placeGroups } from '@/features/principles/lib/places'
import { principleMap } from '@/features/principles/lib/principle-map'
import { projectLayers } from '@/features/principles/lib/project-layers'
import {
  ERRORS_ID,
  GENERAL_ID,
  MODULES_ID,
  REST_ID,
  RUST_ID,
  SQL_ID,
  TAURI_ID,
  library,
  rust,
  set,
  topics
} from './principle-fixtures'

const [generalLanguage, rustLanguage, sqlLanguage] = languagesOf(library)

describe('the principle map', () => {
  it('puts General first, then languages by name, each with its frameworks by name', () => {
    expect(languagesOf(library).map((entry) => entry.language.id)).toEqual([GENERAL_ID, RUST_ID, SQL_ID])
    expect(rustLanguage!.frameworks.map((framework) => framework.id)).toEqual([REST_ID, TAURI_ID])
  })

  it('puts General first whatever its name sorts to', () => {
    const renamed = [set({ id: SQL_ID, name: 'Ada' }), set({ id: GENERAL_ID, name: 'Zeta', general: true })]

    expect(languagesOf(renamed).map((entry) => entry.language.name)).toEqual(['Zeta', 'Ada'])
  })

  it('names General as a place of its own kind', () => {
    const [column] = placeGroups(languagesOf(library))[0]!.columns
    const [layer] = languageLayers(generalLanguage!, null)

    expect(column).toMatchObject({ id: GENERAL_ID, name: 'General', kind: 'general' })
    expect(layer).toMatchObject({ id: GENERAL_ID, kind: 'general', group: 'Any language' })
  })

  it('starts what a project follows with General and ends with its own', () => {
    const origin = { kind: 'SET', name: '', language: null, adopted: true } as const
    const groups = [
      { origin: { ...origin, id: RUST_ID, general: false }, principles: [] },
      { origin: { ...origin, id: GENERAL_ID, general: true }, principles: [] }
    ]

    const layers = projectLayers(languagesOf(library), groups, 'Vega')

    expect(layers.map((layer) => layer.kind)).toEqual(['general', 'language', 'own'])
    expect(layers.map((layer) => layer.group)).toEqual(['Any language', 'Language', 'This project'])
  })

  it('gives one row per topic in topic order, with one cell per column from general to specific', () => {
    const rows = principleMap(languageLayers(rustLanguage!, null), topics)

    expect(rows.map((row) => row.topic.id)).toEqual([MODULES_ID, ERRORS_ID])
    expect(rows[0]!.cells.map((cell) => cell.layer.name)).toEqual(['Rust', 'REST interface', 'Tauri'])
    expect(rows[0]!.cells.map((cell) => cell.principles.length)).toEqual([1, 0, 1])
    expect(rows[1]!.cells.map((cell) => cell.principles.length)).toEqual([1, 0, 0])
  })

  it('brings a focused framework next to the language and groups the framework columns', () => {
    const layers = languageLayers(rustLanguage!, TAURI_ID)

    expect(layers.map((layer) => layer.name)).toEqual(['Rust', 'Tauri', 'REST interface'])
    expect(layers.map((layer) => layer.group)).toEqual(['Language', 'Frameworks of Rust', ''])
    expect(layers.map((layer) => layer.closesGroup)).toEqual([true, false, true])
  })

  it('gives a language with no framework a single column', () => {
    const layers = languageLayers(sqlLanguage!, null)

    expect(layers.map((layer) => layer.name)).toEqual(['SQL'])
    expect(principleMap(layers, topics).map((row) => row.cells.length)).toEqual([1, 1])
  })

  it('counts coverage, totals and how each project uses a set', () => {
    expect(coverageOf(rust, topics).map((entry) => entry.count)).toEqual([1, 1])
    expect(libraryTotals(languagesOf(library))).toEqual({ principles: 4, languages: 2, frameworks: 2 })
    expect(useMarksOf(rust).map((mark) => mark.detail)).toEqual(['Whole, 1 left out', 'Chosen, 1'])
  })

  it('finds in titles and texts ignoring case, keeping where each one is filed', () => {
    const hits = findPrinciples(languagesOf(library), topics, 'ERROR')

    expect(hits).toHaveLength(1)
    expect(hits[0]).toMatchObject({ language: 'Rust', framework: null, topic: 'Errors' })
    expect(hits[0]!.title.filter((run) => run.match).map((run) => run.text)).toEqual(['error'])
    expect(hits[0]!.snippet.map((run) => run.text).join('')).toBe('An error is a value.')
    expect(findPrinciples(languagesOf(library), topics, 'window')[0]).toMatchObject({ framework: 'Tauri' })
    expect(findPrinciples(languagesOf(library), topics, '  ')).toEqual([])
  })

  it('marks a needle that holds pattern characters literally', () => {
    expect(markRuns('Call f() once', 'f()').filter((run) => run.match).map((run) => run.text)).toEqual(['f()'])
  })
})
