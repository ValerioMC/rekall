import { describe, expect, it } from 'vitest'
import {
  EMPTY_TRAIL,
  TRAIL_LENGTH,
  nameUnnamed,
  parseTrail,
  reachOf,
  recordPop,
  recordPush,
  recordReplace,
  type TrailEntry,
  type TrailRecord
} from '@/common/shell/history-trail'

function entryAt(position: number, path: string): TrailEntry {
  return { position, address: { path, query: {} }, name: null }
}

function journey(...paths: string[]): TrailRecord {
  return paths.reduce((record, path, index) => recordPush(record, entryAt(index + 1, path)), EMPTY_TRAIL)
}

function pathsOf(entries: readonly TrailEntry[]): string[] {
  return entries.map((entry) => entry.address.path)
}

describe('the history trail', () => {
  it('lists the places on each side of the current one, nearest first', () => {
    const atHelp = recordPop(journey('/rv-253/plan', '/knowledge', '/settings/help', '/rv-250/description'), 3)

    const reach = reachOf(atHelp)

    expect(pathsOf(reach.back)).toEqual(['/knowledge', '/rv-253/plan'])
    expect(pathsOf(reach.forward)).toEqual(['/rv-250/description'])
  })

  it('drops the places ahead when a push follows a move back', () => {
    const backAtKnowledge = recordPop(journey('/rv-253/plan', '/knowledge', '/settings/help', '/rv-250/description'), 2)

    const pushed = recordPush(backAtKnowledge, entryAt(3, '/calendar'))

    expect(pathsOf(pushed.entries)).toEqual(['/rv-253/plan', '/knowledge', '/calendar'])
    expect(reachOf(pushed).forward).toEqual([])
  })

  it('overwrites only the replaced entry and keeps the places ahead', () => {
    const backAtKnowledge = recordPop(journey('/rv-253/plan', '/knowledge', '/settings/help'), 2)

    const replaced = recordReplace(backAtKnowledge, entryAt(2, '/knowledge/page'))

    expect(pathsOf(replaced.entries)).toEqual(['/rv-253/plan', '/knowledge/page', '/settings/help'])
    expect(replaced.current).toBe(2)
  })

  it('moves only the current position on a pop', () => {
    const record = journey('/rv-253/plan', '/knowledge', '/settings/help')

    const popped = recordPop(record, 1)

    expect(popped.entries).toEqual(record.entries)
    expect(popped.current).toBe(1)
  })

  it('keeps no more than the trail length, dropping the oldest', () => {
    const paths = Array.from({ length: TRAIL_LENGTH + 5 }, (_unused, index) => `/screen/${index + 1}`)

    const record = journey(...paths)

    expect(record.entries).toHaveLength(TRAIL_LENGTH)
    expect(record.entries[0]?.position).toBe(6)
  })

  it('names only the entries recorded before they could be named', () => {
    const kept = { title: 'Settings · Help', context: null, kind: 'screen' as const }
    const record = recordPush(journey('/rv-253/plan'), { ...entryAt(2, '/settings/help'), name: kept })

    const named = nameUnnamed(record, (address) => ({ title: address.path, context: null, kind: 'task' }))

    expect(named.entries.map((entry) => entry.name?.title)).toEqual(['/rv-253/plan', 'Settings · Help'])
  })

  it('starts empty from a stored record that is malformed', () => {
    expect(parseTrail('{not json')).toEqual(EMPTY_TRAIL)
    expect(parseTrail(JSON.stringify({ current: 1, entries: [{ position: 'one' }] }))).toEqual(EMPTY_TRAIL)
  })

  it('reads back a stored record', () => {
    const record = journey('/rv-253/plan', '/knowledge')

    expect(parseTrail(JSON.stringify(record))).toEqual(record)
  })

  it('reads back the stored name of a deviation, so it still reads as one once deleted', () => {
    const name = { title: 'RV-247 · Deviation of step 2', context: 'VFORGE / Rekall vR', kind: 'deviation' as const }
    const record = recordPush(EMPTY_TRAIL, { ...entryAt(1, '/console'), name })

    expect(parseTrail(JSON.stringify(record))).toEqual(record)
  })
})
