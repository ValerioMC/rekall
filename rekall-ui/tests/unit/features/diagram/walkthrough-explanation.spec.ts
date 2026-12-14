import { describe, expect, it } from 'vitest'
import { DiagramSchema } from '@/features/diagram/api/schemas/diagram.schema'
import { callTreeOf } from '@/features/diagram/lib/call-tree'
import { answerRuns } from '@/features/diagram/lib/walkthrough/answer-links'
import { beatMarks } from '@/features/diagram/lib/walkthrough/beat-marks'
import { glossedBlocks } from '@/features/diagram/lib/walkthrough/glossary'
import { beatIndexOfReference, parseStepReference } from '@/features/diagram/lib/walkthrough/step-reference'
import { walkthroughBeats } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import { VEGA, summary } from './diagram.fixtures'
import type { SequenceScene } from '@/features/diagram/lib/scene/sequence-scene'
import type { DiagramExplanation, Term } from '@/features/diagram/model/diagram'

const SCENE: SequenceScene = {
  participants: [
    { id: 'U', label: 'Browser', isActor: true },
    { id: 'T', label: 'TimelineService', isActor: false }
  ],
  boxes: [],
  autonumber: false,
  steps: [
    { type: 'message', number: 1, from: 'U', to: 'T', text: 'query(period)', line: 'solid', head: 'arrow' },
    { type: 'message', number: 2, from: 'T', to: 'U', text: 'rows', line: 'dashed', head: 'arrow' },
    { type: 'message', number: 3, from: 'T', to: 'T', text: 'page(offset)', line: 'solid', head: 'arrow' }
  ]
}
const BEATS = walkthroughBeats(SCENE, callTreeOf(SCENE), null)

const DFP: Term = { term: 'DFP', aliases: ['dfp lane', 'Data Flow Plan'], definition: 'The plan a mission flies.' }

const SHEET = { kind: 'sequence', mermaid: 'sequenceDiagram\n  A->>B: hi' }
const BASE = { ...summary('6f9c1f0e-9a51-4f0a-8f5e-3c1b2a4d5e6f', VEGA), projectId: '0b1c2d3e-4f50-4617-8899-aabbccddeeff', sheets: [SHEET] }

describe('the richer explanation as the server sends it', () => {
  it('reads a rule as plain text or with the steps that enforce it', () => {
    const diagram = DiagramSchema.parse({ ...BASE, explanation: { answer: 'A.', invariants: ['Plain.', { text: 'Linked.', steps: ['#2'] }] } })
    expect(diagram.explanation?.invariants).toEqual([
      { text: 'Plain.', steps: [] },
      { text: 'Linked.', steps: ['#2'] }
    ])
  })

  it('reads history, terms, objects, variants, failures, loops and where a failure is raised', () => {
    const diagram = DiagramSchema.parse({
      ...BASE,
      sheets: [{ ...SHEET, walkthrough: { messages: { '#9': { output: '401', raisedAt: '#2' } }, loops: { '#3': { passes: 3, note: '1,000 + 624 rows' } } } }],
      explanation: {
        answer: 'A.',
        provenance: 'SA-53 · SA-57',
        terms: [{ term: 'DFP', definition: 'The plan.' }],
        objects: [{ name: 'Period', what: 'The window.', createdAt: '#4' }],
        chapters: [
          { title: 'Read each source', summary: 'Once per source.', fromMessage: 4, toMessage: 39, variants: [{ name: 'Überlog', fromMessage: 4, toMessage: 15 }], differences: [{ topic: 'Paging', text: 'Keyset.' }] },
          { title: 'When it goes wrong', summary: 'Refusals.', fromMessage: 40, toMessage: 44, kind: 'failure' }
        ]
      }
    })
    const explanation = diagram.explanation!
    expect(explanation.provenance).toBe('SA-53 · SA-57')
    expect(explanation.terms).toEqual([{ term: 'DFP', aliases: [], definition: 'The plan.' }])
    expect(explanation.objects).toEqual([{ name: 'Period', what: 'The window.', example: null, runtime: null, createdAt: '#4', usedAt: [] }])
    expect(explanation.chapters[0]).toMatchObject({ kind: 'story', variants: [{ name: 'Überlog', fromMessage: 4, toMessage: 15 }], differences: [{ topic: 'Paging', text: 'Keyset.', steps: [] }] })
    expect(explanation.chapters[1]!.kind).toBe('failure')
    expect(diagram.sheets[0]!.walkthrough?.loops).toEqual({ '#3': { passes: 3, note: '1,000 + 624 rows' } })
    expect(diagram.sheets[0]!.walkthrough?.messages['#9']?.raisedAt).toBe('#2')
  })
})

describe('a step reference', () => {
  it('names message n of sheet 0 as #n and of sheet s as s#n', () => {
    expect(parseStepReference('#7')).toEqual({ sheet: 0, message: 7 })
    expect(parseStepReference('2#14')).toEqual({ sheet: 2, message: 14 })
    expect(parseStepReference('#0')).toBeNull()
    expect(parseStepReference('step 7')).toBeNull()
  })

  it('plays the beat it names on the open sheet, a folded reply playing its call', () => {
    expect(beatIndexOfReference(BEATS, '#3', 0)).toBe(1)
    expect(beatIndexOfReference(BEATS, '#2', 0)).toBe(0)
    expect(beatIndexOfReference(BEATS, '1#3', 0)).toBe(-1)
    expect(beatIndexOfReference(BEATS, '#12', 0)).toBe(-1)
  })
})

describe('an answer paragraph', () => {
  it('ends with the chapters it links to', () => {
    expect(answerRuns('The query fans out to three sources. [[chapter:2]] [[chapter:3]]')).toEqual([
      { kind: 'prose', text: 'The query fans out to three sources.' },
      { kind: 'chapter', number: 2 },
      { kind: 'chapter', number: 3 }
    ])
    expect(answerRuns('No links.')).toEqual([{ kind: 'prose', text: 'No links.' }])
  })
})

describe('the glossary', () => {
  it('marks only the first use of a term across the article, by any of its names', () => {
    const runs = glossedBlocks(
      [
        { id: 'answer', text: 'Each dfp lane is read. The DFP stays.' },
        { id: 'explain', text: 'Reads the `DFP` again.' }
      ],
      [DFP]
    )
    expect(runs.get('answer')).toEqual([
      { text: 'Each ', code: false, term: null },
      { text: 'dfp lane', code: false, term: DFP },
      { text: ' is read. The DFP stays.', code: false, term: null }
    ])
    expect(runs.get('explain')).toEqual([
      { text: 'Reads the ', code: false, term: null },
      { text: 'DFP', code: true, term: null },
      { text: ' again.', code: false, term: null }
    ])
  })

  it('marks code that names a term and leaves a term inside a longer word alone', () => {
    const runs = glossedBlocks([{ id: 'a', text: 'The DFPS file, then `Data Flow Plan`.' }], [DFP])
    expect(runs.get('a')?.filter((run) => run.term !== null)).toEqual([{ text: 'Data Flow Plan', code: true, term: DFP }])
  })
})

describe('the marks of a step', () => {
  const EXPLANATION: DiagramExplanation = {
    answer: 'A.',
    provenance: null,
    invariants: [{ text: 'A query never spans more than 31 days.', steps: ['#1'] }, { text: 'Plain.', steps: [] }],
    chapters: [],
    terms: [],
    objects: [
      { name: 'TimelineQuery', what: 'What was asked.', example: null, runtime: 'browser', createdAt: '#1', usedAt: ['#3'] },
      { name: 'Page', what: 'One slice.', example: null, runtime: 'module', createdAt: '1#3', usedAt: [] }
    ]
  }

  it('says which objects it makes or uses and which rules it enforces', () => {
    expect(beatMarks(BEATS[0]!, EXPLANATION, 0)).toEqual([
      { kind: 'makes', label: 'TimelineQuery', detail: 'What was asked.' },
      { kind: 'enforces', label: 'rule 1', detail: 'A query never spans more than 31 days.' }
    ])
    expect(beatMarks(BEATS[1]!, EXPLANATION, 0)).toEqual([{ kind: 'uses', label: 'TimelineQuery', detail: 'What was asked.' }])
    expect(beatMarks(BEATS[0]!, null, 0)).toEqual([])
  })
})
