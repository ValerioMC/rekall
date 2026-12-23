import { describe, expect, it } from 'vitest'
import { placeKind } from '@/features/talk/lib/place-kind'
import { placeTitle } from '@/features/talk/lib/place-title'
import type { TalkPlace } from '@/features/talk/model/talk'

function place(title: string, address: string, anchor: string | null = 'project:vega'): TalkPlace {
  return { title, context: 'acme', anchor, address }
}

describe('how the panel names a place', () => {
  it.each<[string, TalkPlace, string, string]>([
    ['a knowledge page by its own title', place('Vega · Knowledge · Voice dictation', '/projects/p1/knowledge/page/s-1'), 'Voice dictation', 'knowledge'],
    ['a title that holds the separator whole', place('Vega · Knowledge · Runs · Knowledge · Flows', '/projects/p1/knowledge/page/s-1'), 'Runs · Knowledge · Flows', 'knowledge'],
    ['the tab itself in full', place('Vega · Knowledge', '/projects/p1/knowledge'), 'Vega · Knowledge', 'knowledge'],
    ['another project tab in full', place('Vega · Tasks', '/projects/p1/tasks'), 'Vega · Tasks', 'project'],
    ['a task in full', place('RV-1 · Notes · A · Knowledge · B', '/task/t-1/notes/n-1', 'task:RV-1'), 'RV-1 · Notes · A · Knowledge · B', 'task'],
    ['a screen of no record in full', place('Review · Knowledge', '/review/knowledge', null), 'Review · Knowledge', 'screen']
  ])('names %s', (_name, shown, title, kind) => {
    expect(placeTitle(shown)).toBe(title)
    expect(placeKind(shown)).toBe(kind)
  })
})
