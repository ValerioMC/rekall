import { describe, expect, it } from 'vitest'
import { callTreeOf } from '@/features/diagram/lib/call-tree'
import { beatIndexOf, chapterAt, firstBeatInto, walkthroughBeats, walkthroughChapters, walkthroughSpotlight } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import { SCENARIO_POSITION, advance, enter, isOnScenario, leave, leaveTo, moveTo, retreat, startAt, topOf } from '@/features/diagram/lib/walkthrough/walkthrough-cursor'
import type { MessageLine, SequenceScene, SequenceStep } from '@/features/diagram/lib/scene/sequence-scene'
import type { Walkthrough, WalkthroughChapter } from '@/features/diagram/model/diagram'

function sequence(...messages: [from: string, to: string, text: string, line?: MessageLine][]): SequenceScene {
  const steps: SequenceStep[] = messages.map(([from, to, text, line], index) => ({ type: 'message', number: index + 1, from, to, text, line: line ?? 'solid', head: 'arrow' }))
  return { participants: [], boxes: [], steps, autonumber: false }
}

const ORDER = sequence(['C', 'S', 'place(order)'], ['S', 'S', 'validate'], ['S', 'DB', 'insert'], ['DB', 'S', 'id', 'dashed'], ['S', 'C', 'Order', 'dashed'])

const WORDS: Walkthrough = {
  external: ['DB'],
  loops: {},
  messages: {
    '#1': { explain: 'Hands the order on', input: '{ sku: "A-7" }', output: 'Order', opens: 1, raisedAt: null },
    '#3': { explain: null, input: 'order', output: 'id', opens: null, raisedAt: null }
  }
}

describe('walkthroughBeats', () => {
  const beats = walkthroughBeats(ORDER, callTreeOf(ORDER), WORDS)

  it('plays calls and self-calls in order, folding each reply that only carries a value into its call', () => {
    expect(beats.map((beat) => [beat.key, beat.motion, beat.depth, beat.foldedReply])).toEqual([
      ['#1', 'call', 0, 5],
      ['#2', 'self', 1, null],
      ['#3', 'call', 1, 4]
    ])
  })

  it('carries what the walkthrough says, the call showing what its folded reply returns', () => {
    expect(beats[0]).toMatchObject({ explain: 'Hands the order on', input: '{ sku: "A-7" }', output: 'Order', opens: 1 })
    expect(beats[2]).toMatchObject({ output: 'id', explain: null })
  })

  it('keeps a reply the walkthrough explains as a step of its own', () => {
    const refused: Walkthrough = { external: [], loops: {}, messages: { ...WORDS.messages, '#4': { explain: 'No row: the insert is refused', input: null, output: null, opens: null, raisedAt: null } } }
    const kept = walkthroughBeats(ORDER, callTreeOf(ORDER), refused)
    expect(kept.map((beat) => beat.key)).toEqual(['#1', '#2', '#3', '#4'])
    expect(kept[3]).toMatchObject({ motion: 'reply', answers: 3, explain: 'No row: the insert is refused' })
    expect(kept[2]?.foldedReply).toBeNull()
  })

  it('folds the silent replies of a sequence that has no walkthrough, with nothing to say', () => {
    const bare = walkthroughBeats(ORDER, callTreeOf(ORDER), null)
    expect(bare.map((beat) => beat.key)).toEqual(['#1', '#2', '#3'])
    expect(bare.every((beat) => beat.explain === null && beat.opens === null)).toBe(true)
  })

  it('starts a participant at the first beat that reaches it, or that it starts', () => {
    expect(firstBeatInto(beats, 'DB')).toBe(2)
    expect(firstBeatInto(beats, 'C')).toBe(0)
    expect(firstBeatInto(beats, 'nobody')).toBe(-1)
  })

  it('finds the beat a clicked arrow stands for, a folded reply going to its call', () => {
    expect(beatIndexOf(beats, '#3')).toBe(2)
    expect(beatIndexOf(beats, '#5')).toBe(0)
    expect(beatIndexOf(beats, 'DB')).toBe(2)
  })

  it('lights what has been played and selects the current beat', () => {
    const lit = walkthroughSpotlight(beats, 2)
    expect(lit?.selected).toBe('#3')
    expect([...(lit?.edges ?? [])]).toEqual(['#1', '#2', '#3'])
    expect(lit?.nodes.has('DB')).toBe(true)
    expect(walkthroughSpotlight(beats, 9)).toBeNull()
  })

  it('lights a folded reply once the sequence has gone past it', () => {
    const publish = sequence(['C', 'S', 'place'], ['S', 'DB', 'insert'], ['DB', 'S', 'id', 'dashed'], ['S', 'Q', 'publish'], ['S', 'C', 'Order', 'dashed'])
    const played = walkthroughBeats(publish, callTreeOf(publish), null)
    expect(played.map((beat) => beat.key)).toEqual(['#1', '#2', '#4'])
    expect([...(walkthroughSpotlight(played, 2)?.edges ?? [])]).toEqual(['#1', '#2', '#4', '#3'])
  })
})

describe('walkthroughChapters', () => {
  const beats = walkthroughBeats(ORDER, callTreeOf(ORDER), WORDS)
  const TAKE: WalkthroughChapter = { title: 'Take the order', summary: 'The controller hands it on.', sheet: 0, fromMessage: 1, toMessage: 2, kind: 'story', variants: [], differences: [] }
  const STORE: WalkthroughChapter = { title: 'Store it', summary: 'One insert, one id.', sheet: 0, fromMessage: 3, toMessage: 5, kind: 'story', variants: [], differences: [] }

  it('groups the beats under the chapters of their sheet, in the order they play', () => {
    const chapters = walkthroughChapters(beats, [TAKE, STORE], 0)
    expect(chapters).toMatchObject([
      { title: 'Take the order', summary: 'The controller hands it on.', beats: [0, 1] },
      { title: 'Store it', summary: 'One insert, one id.', beats: [2] }
    ])
    expect(chapterAt(chapters, 2)).toBe(1)
    expect(chapterAt(chapters, -1)).toBe(-1)
  })

  it('reads an older walkthrough, or another sheet, as one untitled run', () => {
    expect(walkthroughChapters(beats, [], 0)).toMatchObject([{ title: null, summary: null, beats: [0, 1, 2] }])
    expect(walkthroughChapters(beats, [{ ...TAKE, sheet: 1 }], 0)).toMatchObject([{ title: null, summary: null, beats: [0, 1, 2] }])
  })

  it('keeps the beats no chapter names as an untitled run where they play', () => {
    expect(walkthroughChapters(beats, [STORE], 0)).toMatchObject([
      { title: null, summary: null, beats: [0, 1] },
      { title: 'Store it', summary: 'One insert, one id.', beats: [2] }
    ])
  })
})

describe('walkthrough cursor', () => {
  it('moves within a sheet and stops at both ends', () => {
    const start = startAt(0)
    expect(retreat(start)).toBeNull()
    const second = advance(start, 3)!
    expect(topOf(second).position).toBe(1)
    expect(advance(moveTo(start, 2, 3), 3)).toBeNull()
    expect(topOf(moveTo(start, 99, 3)).position).toBe(2)
  })

  it('steps into a call and comes back onward at its end, or onto the call when walking back', () => {
    const atCall = moveTo(startAt(0), 1, 5)
    const inside = enter(atCall, 2, 'place(order)')
    expect(topOf(inside)).toEqual({ sheetIndex: 2, position: 0, via: 'place(order)' })
    expect(topOf(advance(moveTo(inside, 3, 4), 4)!)).toEqual({ sheetIndex: 0, position: 2, via: null })
    expect(topOf(retreat(inside)!)).toEqual({ sheetIndex: 0, position: 1, via: null })
    expect(leave(startAt(0), true)).toEqual(startAt(0))
  })

  it('backs out to any frame it went through', () => {
    const deep = enter(enter(startAt(0), 1, 'a'), 2, 'b')
    expect(leaveTo(deep, 0)).toEqual(startAt(0))
    expect(leaveTo(deep, 1).map((frame) => frame.sheetIndex)).toEqual([0, 1])
  })

  it('opens on the scenario, goes on to message 1, and walks back to it', () => {
    const opening = startAt(0, true)
    expect(isOnScenario(opening)).toBe(true)
    const first = advance(opening, 3)!
    expect(topOf(first).position).toBe(0)
    expect(isOnScenario(retreat(first, true)!)).toBe(true)
    expect(retreat(opening, true)).toBeNull()
    expect(retreat(first, false)).toBeNull()
  })

  it('never shows the scenario inside a call stepped into', () => {
    const inside = enter(moveTo(startAt(0, true), 1, 5), 1, 'place(order)')
    expect(isOnScenario(inside)).toBe(false)
    expect(topOf(retreat(inside, true)!)).toEqual({ sheetIndex: 0, position: 1, via: null })
    expect(topOf(moveTo(startAt(0, true), SCENARIO_POSITION, 5)).position).toBe(0)
  })
})
