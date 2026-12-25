import { describe, expect, it } from 'vitest'
import { languageLayers } from '@/features/principles/lib/language-layers'
import { findPrinciples, markRuns } from '@/features/principles/lib/principle-find'
import { coverageOf, languagesOf, libraryTotals, useMarksOf } from '@/features/principles/lib/principle-library'
import { principleMap } from '@/features/principles/lib/principle-map'
import {
  ERRORS_ID,
  MODULES_ID,
  REST_ID,
  RUST_ID,
  SQL_ID,
  TAURI_ID,
  library,
  rust,
  topics
} from './principle-fixtures'

const [rustLanguage, sqlLanguage] = languagesOf(library)

describe('the principle map', () => {
  it('puts languages by name, each with its frameworks by name', () => {
    expect(languagesOf(library).map((entry) => entry.language.id)).toEqual([RUST_ID, SQL_ID])
    expect(rustLanguage!.frameworks.map((framework) => framework.id)).toEqual([REST_ID, TAURI_ID])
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
    expect(libraryTotals(languagesOf(library))).toEqual({ principles: 3, languages: 2, frameworks: 2 })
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
