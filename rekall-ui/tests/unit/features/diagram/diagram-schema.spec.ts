import { describe, expect, it } from 'vitest'
import { DiagramDriftSchema, DiagramSchema } from '@/features/diagram/api/schemas/diagram.schema'
import { SCENARIO, VEGA, summary } from './diagram.fixtures'

const SHEET = { kind: 'sequence', mermaid: 'sequenceDiagram\n  A->>B: hi' }

describe('the diagram schema', () => {
  it('reads the scenario a diagram follows', () => {
    const diagram = DiagramSchema.parse({ ...summary('6f9c1f0e-9a51-4f0a-8f5e-3c1b2a4d5e6f', VEGA), projectId: '0b1c2d3e-4f50-4617-8899-aabbccddeeff', scenario: SCENARIO, sheets: [SHEET] })
    expect(diagram.scenario).toEqual(SCENARIO)
  })

  it('reads a diagram without one, imported or stored earlier, as having none', () => {
    const base = { ...summary('6f9c1f0e-9a51-4f0a-8f5e-3c1b2a4d5e6f', VEGA), projectId: '0b1c2d3e-4f50-4617-8899-aabbccddeeff', sheets: [SHEET] }
    expect(DiagramSchema.parse(base).scenario).toBeNull()
    expect(DiagramSchema.parse({ ...base, scenario: null }).scenario).toBeNull()
  })

  it('reads the developer explanation, filling what the server leaves out', () => {
    const base = { ...summary('6f9c1f0e-9a51-4f0a-8f5e-3c1b2a4d5e6f', VEGA), projectId: '0b1c2d3e-4f50-4617-8899-aabbccddeeff', commitHash: 'c8bce30', sheets: [SHEET] }
    const diagram = DiagramSchema.parse({ ...base, explanation: { answer: 'A row and a keychain entry.', chapters: [{ title: 'Bind', summary: 'Labels it.', fromMessage: 1, toMessage: 3 }] } })
    expect(diagram.explanation).toEqual({ answer: 'A row and a keychain entry.', provenance: null, invariants: [], chapters: [{ title: 'Bind', summary: 'Labels it.', sheet: 0, fromMessage: 1, toMessage: 3, kind: 'story', variants: [], differences: [] }], terms: [], objects: [] })
    expect(diagram.commitHash).toBe('c8bce30')
    expect(DiagramSchema.parse(base).explanation).toBeNull()
  })

  it('reads a drift report with each kind of drifted link', () => {
    const drift = DiagramDriftSchema.parse({
      diagramId: '6f9c1f0e-9a51-4f0a-8f5e-3c1b2a4d5e6f',
      status: 'DRIFTED',
      commitHash: 'c8bce30',
      currentHead: '4e1d0a2',
      canRelinkLines: false,
      driftedLinks: [
        { sheet: 0, key: '#1', sourceIndex: 0, file: 'src/a.rs', startLine: 3, endLine: 5, kind: { type: 'SHIFTED', startLine: 23, endLine: 25 } },
        { sheet: 0, key: '#2', sourceIndex: 0, file: 'src/b.rs', kind: { type: 'OUT_OF_RANGE', totalLines: 12 } }
      ]
    })
    expect(drift.driftedLinks[0]?.kind).toEqual({ type: 'SHIFTED', startLine: 23, endLine: 25 })
    expect(drift.driftedLinks[1]).toMatchObject({ startLine: null, symbol: null, kind: { type: 'OUT_OF_RANGE', totalLines: 12 } })
  })
})
