import { describe, expect, it } from 'vitest'
import {
  OWN_PLACE,
  ideaLimit,
  ideaOf,
  lastWorkedProject,
  placeOptions,
  placeTermsOf,
  requestOf,
  spotOf
} from '@/features/principles/lib/principle-discussion'
import { languagesOf } from '@/features/principles/lib/principle-library'
import type { ProjectStatus } from '@/features/catalog/model/project-status'
import { ERRORS_ID, GENERAL_ID, MODULES_ID, ORION_ID, REST_ID, RUST_ID, SQL_ID, TAURI_ID, VEGA_ID, library, topics } from './principle-fixtures'

const languages = languagesOf(library)
const folder = (id: typeof VEGA_ID, repoFolder: string | null, status: ProjectStatus = 'ACTIVE') => ({ id, repoFolder, status })

describe('where a principle discussion starts', () => {
  it('names a framework with its language, and a language alone', () => {
    expect(placeTermsOf({ place: TAURI_ID, topicId: ERRORS_ID }, languages, topics)).toEqual({ language: 'Rust', framework: 'Tauri', topic: 'Errors' })
    expect(placeTermsOf({ place: RUST_ID, topicId: null }, languages, topics)).toEqual({ language: 'Rust' })
    expect(placeTermsOf({ place: GENERAL_ID, topicId: null }, languages, topics)).toEqual({ language: 'General' })
  })

  it('leaves out what the session is asked to suggest', () => {
    expect(placeTermsOf({ place: null, topicId: null }, languages, topics)).toEqual({})
  })

  it('says in the idea that the principle is for one project only, and reads the idea back without it', () => {
    const request = requestOf({ idea: '  Name every channel  ', place: OWN_PLACE })

    expect(request).toBe('Only for this project: Name every channel')
    expect(ideaOf({ idea: request })).toBe('Name every channel')
    expect(ideaOf(undefined)).toBe('')
  })

  it('never lets the idea and what is added to it pass what the server reads', () => {
    const longest = 'a'.repeat(ideaLimit(OWN_PLACE))

    expect(requestOf({ idea: longest, place: OWN_PLACE })).toHaveLength(2000)
    expect(ideaLimit(RUST_ID)).toBe(2000)
  })

  it('finds the square a session was opened on, whatever the case of its names', () => {
    expect(spotOf({ language: 'rust', framework: 'tauri', topic: 'errors' }, languages, topics)).toEqual({ setId: TAURI_ID, topicId: ERRORS_ID })
    expect(spotOf({ language: 'Rust', topic: 'Modules' }, languages, topics)).toEqual({ setId: RUST_ID, topicId: MODULES_ID })
  })

  it('finds no square without a topic, or for a place that is gone', () => {
    expect(spotOf({ language: 'Rust' }, languages, topics)).toBeNull()
    expect(spotOf({ language: 'Rust', framework: 'Gone', topic: 'Errors' }, languages, topics)).toBeNull()
    expect(spotOf(undefined, languages, topics)).toBeNull()
  })

  it('offers General first, each language with its frameworks, and the project last', () => {
    expect(placeOptions(languages, 'Vega')).toEqual([
      { value: GENERAL_ID, label: 'General' },
      { value: RUST_ID, label: 'Rust', group: 'Rust' },
      { value: REST_ID, label: 'REST interface', group: 'Rust' },
      { value: TAURI_ID, label: 'Tauri', group: 'Rust' },
      { value: SQL_ID, label: 'SQL', group: 'SQL' },
      { value: OWN_PLACE, label: 'Only Vega', group: 'One project' }
    ])
  })
})

describe('the project a discussion reads', () => {
  const older = { projectId: VEGA_ID, updatedAt: '2026-12-01T10:00:00Z' }
  const newer = { projectId: ORION_ID, updatedAt: '2026-12-20T10:00:00Z' }

  it('is the one last worked in', () => {
    const projects = [folder(VEGA_ID, '/vega'), folder(ORION_ID, '/orion')]

    expect(lastWorkedProject(projects, [older, newer])?.id).toBe(ORION_ID)
  })

  it('passes over a project with no folder, and an archived one', () => {
    expect(lastWorkedProject([folder(VEGA_ID, '/vega'), folder(ORION_ID, null)], [older, newer])?.id).toBe(VEGA_ID)
    expect(lastWorkedProject([folder(VEGA_ID, '/vega'), folder(ORION_ID, '/orion', 'ARCHIVED')], [newer])?.id).toBe(VEGA_ID)
  })

  it('is the first with a folder when nothing was worked on, and none when there is none', () => {
    expect(lastWorkedProject([folder(VEGA_ID, null), folder(ORION_ID, '/orion')], [])?.id).toBe(ORION_ID)
    expect(lastWorkedProject([folder(VEGA_ID, null)], [older])).toBeNull()
  })
})
