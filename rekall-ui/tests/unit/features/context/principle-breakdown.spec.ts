import { describe, expect, it } from 'vitest'
import { principleBreakdown } from '@/features/context/lib/principle-breakdown'
import { ALWAYS, namedByStep, narrowedPieces, NOT_NAMED, piece, principlesPart } from './principle-pieces.fixtures'

describe('principleBreakdown', () => {
  it('draws General, each loaded language with its frameworks counted in, the own ones and what does not load', () => {
    const { bar } = principleBreakdown(principlesPart(narrowedPieces, 19_600))

    expect(bar.map((shown) => [shown.name, shown.amount, shown.detail])).toEqual([
      ['General', '1k tokens', 'always loads'],
      ['Rust', '2.5k tokens', 'with Axum · named by step 3 +2'],
      ['Project’s own', '2k tokens', 'always loads'],
      ['2 sets not loaded', '1.5k tokens', 'Tauri, TypeScript']
    ])
    expect(bar.map((shown) => shown.loads)).toEqual([true, true, true, false])
  })

  it('counts the frameworks of a language once they are more than two', () => {
    const frameworks = ['Axum', 'SeaORM', 'Tokio'].map((name) =>
      piece({ kind: 'FRAMEWORK', name, language: 'Rust', reason: namedByStep(1) })
    )

    const { bar } = principleBreakdown(principlesPart(frameworks, 10_500))

    expect(bar.map((shown) => shown.detail)).toEqual(['with 3 frameworks · named by step 1'])
  })

  it('has no hollow piece when everything loads, and says auto-commit is off', () => {
    const pieces = [piece(), piece({ kind: 'LANGUAGE', name: 'Rust', reason: { kind: 'AUTO_COMMIT_OFF' } })]

    const { bar, summary } = principleBreakdown(principlesPart(pieces, 7000))

    expect(bar.map((shown) => shown.loads)).toEqual([true, true])
    expect(bar[1]!.detail).toBe('loads because auto-commit is off')
    expect(summary).toEqual({ title: '2k of 2k tokens load', detail: '2 of 2 sets · auto-commit is off' })
  })

  it('measures what loads against everything there is', () => {
    const { summary } = principleBreakdown(principlesPart(narrowedPieces, 19_600))

    expect(summary).toEqual({ title: '5.6k of 7.1k tokens load', detail: '4 of 6 sets' })
  })

  it.each([
    [{ kind: 'NAMED_BY_TASK' } as const, '2 of 2 sets · named by the task'],
    [NOT_NAMED, '1 of 2 sets · no step names one yet']
  ])('says who names the sets: %o', (reason, detail) => {
    const pieces = [piece({ reason: ALWAYS }), piece({ kind: 'LANGUAGE', name: 'Rust', reason })]

    expect(principleBreakdown(principlesPart(pieces, 7000)).summary.detail).toBe(detail)
  })

  it('lists every set with a short reason, frameworks under their language', () => {
    const { rows } = principleBreakdown(principlesPart(narrowedPieces, 19_600))

    expect(rows.map((row) => [row.name, row.nested, row.why, row.amount])).toEqual([
      ['General', false, 'always', '1k'],
      ['Rust', false, 'step 3 +2', '2k'],
      ['Axum', true, 'step 3', '500'],
      ['Tauri', true, '', '500'],
      ['TypeScript', false, '', '1k'],
      ['Project’s own', false, 'always', '2k']
    ])
    expect(rows[2]!.stepTitle).toBe('Serve the route')
    expect(rows[0]!.stepTitle).toBeNull()
  })

  it('names the language of a framework whose language has no set of its own', () => {
    const pieces = [piece({ kind: 'FRAMEWORK', name: 'Vue', language: 'TypeScript', reason: namedByStep(2) })]

    const { bar, rows } = principleBreakdown(principlesPart(pieces, 3500))

    expect(bar.map((shown) => shown.name)).toEqual(['TypeScript'])
    expect(rows.map((row) => [row.name, row.nested])).toEqual([['TypeScript / Vue', false]])
  })
})
