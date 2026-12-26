const PAUSE_SHOWS_AFTER_MS = 500
const NOISE_AFTER_MS = 3000
const WORDS_ARRIVE_WITHIN_MS = 1000
const LAST_WORDS_WAIT_MS = 1500

export type TurnPhase = 'empty' | 'speaking' | 'pausing' | 'settling' | 'over' | 'held' | 'postponed'

const VOICE_WAITS: Readonly<Record<TurnPhase, boolean>> = {
  empty: false,
  speaking: true,
  pausing: true,
  settling: true,
  over: true,
  held: false,
  postponed: false
}

export interface Turn {
  readonly phase: TurnPhase
  readonly changesAt: number | null
}

export interface Heard {
  readonly isSpeaking: boolean
  readonly soundSince: number | null
  readonly quietSince: number | null
  readonly lastWordAt: number | null
}

export interface TurnFacts {
  readonly now: number
  readonly pauseMs: number
  readonly heard: Heard
  readonly hasSettledWords: boolean
  readonly hasDottedWords: boolean
  readonly isListening: boolean
  readonly isPointing: boolean
  readonly heldAt: number | null
  readonly freeSince: number | null
  readonly sendAskedAt: number | null
}

export function turnOf(facts: TurnFacts): Turn {
  if (facts.sendAskedAt !== null) return waitForLastWords(facts, facts.sendAskedAt)
  if (!facts.hasSettledWords && !facts.hasDottedWords) return beforeAnyWord(facts)
  if (isHeld(facts)) return { phase: 'held', changesAt: null }
  if (facts.freeSince === null) return { phase: 'postponed', changesAt: null }
  return pauseSince(Math.max(quietFrom(facts.heard), facts.freeSince), facts)
}

export function voiceWaitsFor(phase: TurnPhase | null): boolean {
  return phase !== null && VOICE_WAITS[phase]
}

export function noWordArrivesAfter(heard: Heard): number {
  return quietFrom(heard) + WORDS_ARRIVE_WITHIN_MS
}

export function soundCountsFrom({ soundSince, quietSince, lastWordAt }: Heard, now: number): number {
  const isRecent = quietSince !== null && now - quietSince < NOISE_AFTER_MS
  const broughtNoWord = soundSince !== null && soundSince > (lastWordAt ?? -Infinity)
  return isRecent && broughtNoWord ? soundSince : now
}

export function bringsNewWord(before: string, after: string): boolean {
  return wordCount(after) > wordCount(before)
}

function waitForLastWords({ now, hasDottedWords, hasSettledWords }: TurnFacts, askedAt: number): Turn {
  const waitsUntil = askedAt + LAST_WORDS_WAIT_MS
  if (!hasDottedWords) return { phase: 'over', changesAt: null }
  if (now < waitsUntil) return { phase: 'settling', changesAt: waitsUntil }
  return { phase: hasSettledWords ? 'over' : 'settling', changesAt: null }
}

function beforeAnyWord({ now, heard }: TurnFacts): Turn {
  const quietAt = quietFrom(heard) + PAUSE_SHOWS_AFTER_MS
  return now < quietAt ? { phase: 'speaking', changesAt: quietAt } : { phase: 'empty', changesAt: null }
}

function isHeld({ isListening, isPointing, heldAt, heard }: TurnFacts): boolean {
  if (!isListening || isPointing) return true
  return heldAt !== null && (heard.lastWordAt ?? -Infinity) < heldAt + WORDS_ARRIVE_WITHIN_MS
}

function pauseSince(quiet: number, { now, pauseMs, hasDottedWords }: TurnFacts): Turn {
  const showsAt = quiet + PAUSE_SHOWS_AFTER_MS
  const endsAt = quiet + pauseMs
  if (now < showsAt) return { phase: 'speaking', changesAt: showsAt }
  if (now < endsAt) return { phase: 'pausing', changesAt: endsAt }
  return { phase: hasDottedWords ? 'settling' : 'over', changesAt: null }
}

function quietFrom({ isSpeaking, soundSince, quietSince, lastWordAt }: Heard): number {
  const lastWord = lastWordAt ?? -Infinity
  const noiseFrom = Math.max(soundSince ?? -Infinity, lastWord) + NOISE_AFTER_MS
  if (isSpeaking) return noiseFrom
  const soundEnd = quietSince ?? -Infinity
  return lastWord > soundEnd + WORDS_ARRIVE_WITHIN_MS ? lastWord : Math.min(soundEnd, noiseFrom)
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter((word) => word !== '').length
}
