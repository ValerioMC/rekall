import { callOf, type CallNode } from '../call-tree'
import { messageKey, messagesOf, type SequenceMessage, type SequenceScene } from '../scene/sequence-scene'
import type { Spotlight } from '../emphasis'
import type { ChapterDifference, ChapterKind, LoopCount, Walkthrough, WalkthroughChapter, WalkthroughMessage } from '@/features/diagram/model/diagram'

/**
 * A sequence played one message at a time. Each beat is a message in order, with how it moves,
 * how deep in the call tree it sits, and what the walkthrough says about it. A reply that only
 * carries a value back is no stop of its own: it folds into the call it answers.
 */

export type BeatMotion = 'call' | 'reply' | 'self'

export interface WalkthroughBeat {
  readonly key: string
  readonly message: SequenceMessage
  readonly motion: BeatMotion
  readonly depth: number
  readonly explain: string | null
  readonly input: string | null
  readonly output: string | null
  readonly opens: number | null
  /** For a reply, the number of the call it answers. */
  readonly answers: number | null
  /** For a call, the number of the silent reply folded into it. */
  readonly foldedReply: number | null
  /** On a failure, the step that raises it. */
  readonly raisedAt: string | null
  /** The passes of the innermost loop around it that the walkthrough counts. */
  readonly loop: LoopCount | null
}

/** One branch of a chapter that tells several the same way, with the beats it plays. */
export interface BeatVariant {
  readonly name: string
  readonly fromMessage: number
  readonly toMessage: number
  readonly beats: readonly number[]
}

/** A run of beats read together: a chapter of the explanation, or the beats no chapter names (`title` null). */
export interface BeatChapter {
  readonly title: string | null
  readonly summary: string | null
  readonly beats: readonly number[]
  readonly kind: ChapterKind
  readonly variants: readonly BeatVariant[]
  readonly differences: readonly ChapterDifference[]
}

type Words = Readonly<Record<string, WalkthroughMessage>>

export function walkthroughBeats(scene: SequenceScene, calls: readonly CallNode[], walkthrough: Walkthrough | null): WalkthroughBeat[] {
  const depths = depthsOf(calls)
  const words = walkthrough?.messages ?? {}
  const messages = messagesOf(scene)
  const silent = silentRepliesByCall(messages, calls, words)
  const folded = new Set([...silent.values()].map((reply) => reply.number))
  const loops = loopStartsOf(scene)
  return messages
    .filter((message) => !folded.has(message.number))
    .map((message) => ({
      ...beatOf(message, calls, words, depths.get(message.number) ?? 0, silent.get(message.number) ?? null),
      loop: countedLoop(loops.get(message.number) ?? [], walkthrough)
    }))
}

/** For each message, the first message of every `loop` around it, innermost first. */
export function loopStartsOf(scene: SequenceScene): Map<number, number[]> {
  const open: { loop: boolean; first: number | null }[] = []
  const starts = new Map<number, number[]>()
  for (const step of scene.steps) {
    if (step.type === 'fragment-start') open.push({ loop: step.kind === 'loop', first: null })
    else if (step.type === 'fragment-end') open.pop()
    else if (step.type === 'message') {
      for (const block of open) block.first ??= step.number
      starts.set(step.number, open.filter((block) => block.loop).map((block) => block.first!).reverse())
    }
  }
  return starts
}

function countedLoop(starts: readonly number[], walkthrough: Walkthrough | null): LoopCount | null {
  const loops = walkthrough?.loops ?? {}
  const counted = starts.find((first) => loops[messageKey(first)] !== undefined)
  return counted === undefined ? null : loops[messageKey(counted)]!
}

/** Groups the beats under the chapters of their sheet, in the order they play; with no chapter on the sheet, all of them form one untitled run. */
export function walkthroughChapters(beats: readonly WalkthroughBeat[], chapters: readonly WalkthroughChapter[], sheetIndex: number): BeatChapter[] {
  const own = chapters.filter((chapter) => chapter.sheet === sheetIndex)
  const runs: { chapter: WalkthroughChapter | null; beats: number[] }[] = []
  beats.forEach((beat, index) => {
    const chapter = own.find((candidate) => beat.message.number >= candidate.fromMessage && beat.message.number <= candidate.toMessage) ?? null
    const last = runs[runs.length - 1]
    if (last && last.chapter === chapter) last.beats.push(index)
    else runs.push({ chapter, beats: [index] })
  })
  return runs.map((run) => ({
    title: run.chapter?.title ?? null,
    summary: run.chapter?.summary ?? null,
    beats: run.beats,
    kind: run.chapter?.kind ?? 'story',
    variants: (run.chapter?.variants ?? []).map((variant) => ({ ...variant, beats: run.beats.filter((index) => within(beats[index]!, variant)) })),
    differences: run.chapter?.differences ?? []
  }))
}

function within(beat: WalkthroughBeat, range: { fromMessage: number; toMessage: number }): boolean {
  return beat.message.number >= range.fromMessage && beat.message.number <= range.toMessage
}

/** The variant of the chapter a beat plays in, or -1 when it plays outside them. */
export function variantOfBeat(chapter: BeatChapter, beat: number): number {
  return chapter.variants.findIndex((variant) => variant.beats.includes(beat))
}

/** The message at the same place in each variant of the chapter, in variant order; empty outside them. */
export function siblingNumbers(chapter: BeatChapter, beat: WalkthroughBeat, index: number): number[] {
  const own = chapter.variants[variantOfBeat(chapter, index)]
  if (!own) return []
  const offset = beat.message.number - own.fromMessage
  return chapter.variants.map((variant) => variant.fromMessage + offset)
}

/** The run the beat at `position` belongs to, or -1 before the first beat. */
export function chapterAt(chapters: readonly BeatChapter[], position: number): number {
  return chapters.findIndex((chapter) => chapter.beats.includes(position))
}

function beatOf(message: SequenceMessage, calls: readonly CallNode[], words: Words, depth: number, reply: SequenceMessage | null): WalkthroughBeat {
  const key = messageKey(message.number)
  const own = words[key]
  const motion = motionOf(message)
  const answers = motion === 'reply' ? answeredCall(calls, message) : null
  const call = answers === null ? undefined : words[messageKey(answers)]
  const returned = reply === null ? undefined : words[messageKey(reply.number)]
  return {
    key,
    message,
    motion,
    depth,
    explain: own?.explain ?? null,
    input: own?.input ?? null,
    output: own?.output ?? call?.output ?? returned?.output ?? null,
    opens: own?.opens ?? null,
    answers,
    foldedReply: reply?.number ?? null,
    raisedAt: own?.raisedAt ?? null,
    loop: null
  }
}

/** Replies the walkthrough says nothing about and that open no sheet, keyed by the call they answer. */
function silentRepliesByCall(messages: readonly SequenceMessage[], calls: readonly CallNode[], words: Words): Map<number, SequenceMessage> {
  const silent = new Map<number, SequenceMessage>()
  for (const message of messages) {
    if (motionOf(message) !== 'reply') continue
    const own = words[messageKey(message.number)]
    const answers = answeredCall(calls, message)
    if (answers !== null && !own?.explain && (own?.opens ?? null) === null) silent.set(answers, message)
  }
  return silent
}

/** The first beat that reaches a participant: where a click on it starts its part of the story. */
export function firstBeatInto(beats: readonly WalkthroughBeat[], participantId: string): number {
  const reaching = beats.findIndex((beat) => beat.message.to === participantId)
  return reaching >= 0 ? reaching : beats.findIndex((beat) => beat.message.from === participantId)
}

/** What has happened up to `position` stays lit, a folded reply once the sequence has passed it; what is still to come waits dimmed. */
export function walkthroughSpotlight(beats: readonly WalkthroughBeat[], position: number): Spotlight | null {
  const current = beats[position]
  if (!current) return null
  const played = beats.slice(0, position + 1)
  const returned = played.flatMap((beat) => (beat.foldedReply !== null && beat.foldedReply < current.message.number ? [messageKey(beat.foldedReply)] : []))
  return {
    selected: current.key,
    nodes: new Set(played.flatMap((beat) => [beat.message.from, beat.message.to])),
    edges: new Set([...played.map((beat) => beat.key), ...returned])
  }
}

function motionOf(message: SequenceMessage): BeatMotion {
  if (message.from === message.to) return 'self'
  return message.line === 'dashed' ? 'reply' : 'call'
}

function answeredCall(calls: readonly CallNode[], reply: SequenceMessage): number | null {
  const node = callOf(calls, reply.number)
  return node && node.reply?.number === reply.number ? node.call.number : null
}

/** A call and its reply sit at the depth of the call; what it calls sits one deeper. */
function depthsOf(nodes: readonly CallNode[], depth = 0, into = new Map<number, number>()): Map<number, number> {
  for (const node of nodes) {
    into.set(node.call.number, depth)
    if (node.reply) into.set(node.reply.number, depth)
    depthsOf(node.children, depth + 1, into)
  }
  return into
}

/** The beat an element of the drawing stands for: a message's own beat, the call a folded reply answers, or where a participant is first reached. */
export function beatIndexOf(beats: readonly WalkthroughBeat[], key: string): number {
  if (!key.startsWith('#')) return firstBeatInto(beats, key)
  const number = Number(key.slice(1))
  return beats.findIndex((beat) => beat.message.number === number || beat.foldedReply === number)
}
