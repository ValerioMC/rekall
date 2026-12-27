import type {
  LibraryPrinciple,
  PrincipleSet,
  PrincipleTopic,
  PrincipleUse
} from '@/features/principles/model/principles'
import { asPrincipleId, asPrincipleSetId, asPrincipleTopicId, asProjectId } from '@/model/branded'

export const VEGA_ID = asProjectId('44444444-4444-4444-8444-444444444444')
export const ORION_ID = asProjectId('55555555-5555-4555-8555-555555555555')

export const GENERAL_ID = asPrincipleSetId('11111111-1111-4111-8111-000000000000')
export const RUST_ID = asPrincipleSetId('11111111-1111-4111-8111-111111111111')
export const TAURI_ID = asPrincipleSetId('11111111-1111-4111-8111-222222222222')
export const REST_ID = asPrincipleSetId('11111111-1111-4111-8111-333333333333')
export const SQL_ID = asPrincipleSetId('11111111-1111-4111-8111-444444444444')

export const MODULES_ID = asPrincipleTopicId('99999999-9999-4999-8999-111111111111')
export const ERRORS_ID = asPrincipleTopicId('99999999-9999-4999-8999-222222222222')

export const MISTAKE_ID = asPrincipleId('22222222-2222-4222-8222-000000000000')
export const DIVIDE_ID = asPrincipleId('22222222-2222-4222-8222-222222222222')
export const VALUES_ID = asPrincipleId('33333333-3333-4333-8333-333333333333')
export const SHELL_ID = asPrincipleId('66666666-6666-4666-8666-666666666666')

export const topics: PrincipleTopic[] = [
  { id: MODULES_ID, name: 'Modules', hint: 'How the code is divided', position: 0 },
  { id: ERRORS_ID, name: 'Errors', hint: null, position: 1 }
]

export const vegaWhole: PrincipleUse = { projectId: VEGA_ID, projectTitle: 'Vega', adoptsSet: true }
export const orionChosen: PrincipleUse = { projectId: ORION_ID, projectTitle: 'Orion', adoptsSet: false }

export function principle(overrides: Partial<LibraryPrinciple> = {}): LibraryPrinciple {
  return {
    id: DIVIDE_ID,
    topicId: MODULES_ID,
    title: 'Divide modules by domain',
    bodyMarkdown: 'Cut by domain.',
    createdAt: '2026-12-23T10:00:00Z',
    updatedAt: '2026-12-23T10:00:00Z',
    usedBy: [],
    leftOutBy: [],
    ...overrides
  }
}

export function set(overrides: Partial<PrincipleSet> = {}): PrincipleSet {
  return {
    id: RUST_ID,
    parentId: null,
    name: 'Rust',
    description: 'Any project written in Rust',
    general: false, filePatterns: [], packageNames: [],
    principles: [],
    usedBy: [],
    ...overrides
  }
}

export const general = set({
  id: GENERAL_ID,
  name: 'General',
  description: 'Principles for any application, whatever its language.',
  general: true, filePatterns: [], packageNames: [],
  principles: [
    principle({
      id: MISTAKE_ID,
      topicId: ERRORS_ID,
      title: 'Say whose mistake a failure is',
      bodyMarkdown: 'Keep what the caller can correct apart.',
      usedBy: [vegaWhole]
    })
  ],
  usedBy: [vegaWhole]
})

export const rust = set({
  principles: [
    principle({ usedBy: [vegaWhole, orionChosen] }),
    principle({
      id: VALUES_ID,
      topicId: ERRORS_ID,
      title: 'Return errors as values',
      bodyMarkdown: 'A function that can fail returns a Result.\nAn error is a value.',
      leftOutBy: [vegaWhole]
    })
  ],
  usedBy: [vegaWhole, orionChosen]
})

export const tauri = set({
  id: TAURI_ID,
  parentId: RUST_ID,
  name: 'Tauri',
  description: 'A desktop window',
  principles: [principle({ id: SHELL_ID, title: 'Keep the shell thin', bodyMarkdown: 'The window draws.' })]
})

export const rest = set({ id: REST_ID, parentId: RUST_ID, name: 'REST interface', description: null })

export const sql = set({ id: SQL_ID, name: 'SQL', description: 'Schemas and migrations' })

export const library: PrincipleSet[] = [sql, tauri, rust, general, rest]
