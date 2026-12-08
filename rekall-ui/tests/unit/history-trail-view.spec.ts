import { describe, expect, it } from 'vitest'
import type { Place, PlaceKind } from '@/common/shell/history-place'
import { placeTitleOf } from '@/common/shell/history-trail-view'

function place(title: string, kind: PlaceKind): Place {
  return { title, context: null, kind, gone: false }
}

describe('cutting a place title for its row', () => {
  it('sets a task code apart from the tab that names its kind and the note after it', () => {
    expect(placeTitleOf(place('RV-253 · Notes · Trail findings', 'note'))).toEqual({
      owner: 'RV-253',
      ownerIsTaskCode: true,
      word: 'Notes',
      tail: 'Trail findings'
    })
  })

  it('keeps every separator of a tail that has its own', () => {
    expect(placeTitleOf(place('RV-253 · Notes · Sync · part two', 'note')).tail).toBe('Sync · part two')
  })

  it('reads a project title as an owner, not a task code', () => {
    expect(placeTitleOf(place('Rekall vR · Knowledge · Panning diagram canvases', 'knowledge'))).toEqual({
      owner: 'Rekall vR',
      ownerIsTaskCode: false,
      word: 'Knowledge',
      tail: 'Panning diagram canvases'
    })
  })

  it('reads a one-part title as its word alone', () => {
    expect(placeTitleOf(place('Diagrams', 'diagram'))).toEqual({ owner: null, ownerIsTaskCode: false, word: 'Diagrams', tail: null })
  })
})
