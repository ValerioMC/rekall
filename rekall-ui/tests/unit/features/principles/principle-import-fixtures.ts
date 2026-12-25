import type {
  PrincipleImportEntry,
  PrincipleImportPreview,
  PrincipleImportSource
} from '@/features/principles/model/principles'
import { DIVIDE_ID, VALUES_ID } from './principle-fixtures'

export function importEntry(overrides: Partial<PrincipleImportEntry> = {}): PrincipleImportEntry {
  return {
    topic: 'Modules',
    title: 'Divide modules by domain',
    bodyMarkdown: 'Cut by domain.',
    state: 'NEW',
    leftOut: false,
    held: null,
    ...overrides
  }
}

export const sameEntry = importEntry({
  title: 'Keep files short',
  state: 'SAME',
  held: { id: DIVIDE_ID, topic: 'Modules', bodyMarkdown: 'Cut by domain.', otherProjects: [] }
})

export const differentEntry = importEntry({
  topic: 'Errors',
  title: 'Return errors as values',
  bodyMarkdown: 'Return a `Result`, always.',
  state: 'DIFFERENT',
  held: { id: VALUES_ID, topic: 'Errors', bodyMarkdown: 'Return a `Result`.', otherProjects: ['Orion', 'Lyra'] }
})

export function importSource(overrides: Partial<PrincipleImportSource> = {}): PrincipleImportSource {
  return {
    language: 'Rust',
    framework: null,
    use: 'WHOLE',
    applyingBeyondFile: 0,
    principles: [importEntry(), sameEntry, differentEntry],
    ...overrides
  }
}

export function importPreview(overrides: Partial<PrincipleImportPreview> = {}): PrincipleImportPreview {
  return {
    projectTitle: 'Rekall vR',
    newLanguages: [],
    newFrameworks: [],
    newTopics: [],
    sources: [importSource()],
    own: [],
    principlesAfter: 3,
    changesChoice: true,
    ...overrides
  }
}
