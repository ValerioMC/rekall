import { describe, expect, it } from 'vitest'
import {
  bringsNewWord,
  noWordArrivesAfter,
  soundCountsFrom,
  turnOf,
  voiceWaitsFor,
  type Heard,
  type TurnFacts,
  type TurnPhase
} from '@/features/talk/lib/turn'

const SILENCE: Heard = { isSpeaking: false, soundSince: null, quietSince: null, lastWordAt: null }
const STOPPED_AT_10_000: Heard = { isSpeaking: false, soundSince: 7_000, quietSince: 10_000, lastWordAt: 10_600 }
const FAN: Heard = { isSpeaking: true, soundSince: 7_000, quietSince: null, lastWordAt: 10_600 }

function facts(over: Partial<TurnFacts> = {}): TurnFacts {
  return {
    now: 10_000,
    pauseMs: 2_000,
    heard: STOPPED_AT_10_000,
    hasSettledWords: true,
    hasDottedWords: false,
    isListening: true,
    isPointing: false,
    heldAt: null,
    freeSince: 0,
    sendAskedAt: null,
    ...over
  }
}

function phaseOf(over: Partial<TurnFacts>): TurnPhase {
  return turnOf(facts(over)).phase
}

describe('the turn of a talk', () => {
  it('begins to speak with a sound, before any word has come', () => {
    expect(turnOf(facts({ heard: SILENCE, hasSettledWords: false }))).toEqual({ phase: 'empty', changesAt: null })

    const sound = { ...SILENCE, isSpeaking: true, soundSince: 10_000 }
    expect(phaseOf({ heard: sound, hasSettledWords: false })).toBe('speaking')
    expect(phaseOf({ heard: sound, hasSettledWords: false, hasDottedWords: true })).toBe('speaking')
  })

  it('pauses half a second after the sound ends, for the pause that was chosen', () => {
    expect(turnOf(facts({ now: 10_499 }))).toEqual({ phase: 'speaking', changesAt: 10_500 })
    expect(turnOf(facts({ now: 10_500 }))).toEqual({ phase: 'pausing', changesAt: 12_000 })
    expect(turnOf(facts({ now: 11_999 }))).toEqual({ phase: 'pausing', changesAt: 12_000 })
    expect(turnOf(facts({ now: 12_000, pauseMs: 5_000 }))).toEqual({ phase: 'pausing', changesAt: 15_000 })
  })

  it('counts from the end of the sound, however late the words arrive', () => {
    const late = { ...STOPPED_AT_10_000, lastWordAt: 10_900 }
    expect(turnOf(facts({ now: 10_900, heard: late })).changesAt).toBe(12_000)
  })

  it('goes back to speaking with a sound', () => {
    expect(phaseOf({ now: 11_900, heard: { ...STOPPED_AT_10_000, isSpeaking: true, soundSince: 11_900, quietSince: null } })).toBe('speaking')
  })

  it('is over when the pause ends, and waits for words that are still dotted', () => {
    expect(turnOf(facts({ now: 12_000 }))).toEqual({ phase: 'over', changesAt: null })
    expect(turnOf(facts({ now: 12_000, hasDottedWords: true }))).toEqual({ phase: 'settling', changesAt: null })
    expect(turnOf(facts({ now: 60_000, hasDottedWords: true }))).toEqual({ phase: 'settling', changesAt: null })
  })

  it('is held by the person, while speaking and during the pause', () => {
    const speaking = { ...STOPPED_AT_10_000, isSpeaking: true, quietSince: null }
    expect(phaseOf({ now: 10_700, heldAt: 10_700, heard: speaking })).toBe('held')
    expect(phaseOf({ now: 60_000, heldAt: 11_000 })).toBe('held')
  })

  it('stays held through a noise and through words said before the hold', () => {
    const door = { isSpeaking: true, soundSince: 20_000, quietSince: null, lastWordAt: 10_600 }
    expect(phaseOf({ now: 20_000, heldAt: 11_000, heard: door })).toBe('held')
    expect(phaseOf({ now: 11_800, heldAt: 10_900, heard: { ...STOPPED_AT_10_000, lastWordAt: 11_800 } })).toBe('held')
  })

  it('speaks again with the first word said after the hold', () => {
    const again = { isSpeaking: true, soundSince: 20_000, quietSince: null, lastWordAt: 20_700 }
    expect(phaseOf({ now: 20_700, heldAt: 11_000, heard: again })).toBe('speaking')
  })

  it('holds a draft found on opening and typed words, which no pause ever sends', () => {
    expect(phaseOf({ now: 60_000, heard: SILENCE, heldAt: 1_000 })).toBe('held')
  })

  it('is held while the microphone is off and while the person points', () => {
    expect(phaseOf({ now: 60_000, isListening: false })).toBe('held')
    expect(phaseOf({ now: 60_000, isPointing: true })).toBe('held')
  })

  it('is postponed while the session takes no message, then starts the pause again', () => {
    expect(turnOf(facts({ now: 60_000, freeSince: null }))).toEqual({ phase: 'postponed', changesAt: null })
    expect(turnOf(facts({ now: 60_000, freeSince: 60_000 }))).toEqual({ phase: 'speaking', changesAt: 60_500 })
    expect(turnOf(facts({ now: 60_500, freeSince: 60_000 }))).toEqual({ phase: 'pausing', changesAt: 62_000 })
  })

  it('takes a sound for a noise three seconds after its last new word', () => {
    expect(turnOf(facts({ now: 13_600, heard: FAN }))).toEqual({ phase: 'speaking', changesAt: 14_100 })
    expect(turnOf(facts({ now: 14_100, heard: FAN }))).toEqual({ phase: 'pausing', changesAt: 15_600 })
    expect(phaseOf({ now: 15_600, heard: FAN })).toBe('over')
  })

  it('does not start the pause again when that noise ends', () => {
    const fanStopped = { isSpeaking: false, soundSince: 7_000, quietSince: 15_000, lastWordAt: 10_600 }
    expect(turnOf(facts({ now: 15_300, heard: fanStopped }))).toEqual({ phase: 'pausing', changesAt: 15_600 })
  })

  it('counts words too faint to be a sound from their own arrival', () => {
    expect(turnOf(facts({ now: 20_000, heard: { ...STOPPED_AT_10_000, lastWordAt: 20_000 } }))).toEqual({ phase: 'speaking', changesAt: 20_500 })
    expect(turnOf(facts({ now: 21_000, heard: { ...SILENCE, lastWordAt: 20_000 } }))).toEqual({ phase: 'pausing', changesAt: 22_000 })
  })

  it('sends at once when asked, or after the last words have had a second and a half to settle', () => {
    const asked = { now: 10_000, sendAskedAt: 10_000, heldAt: null }
    expect(phaseOf(asked)).toBe('over')
    expect(turnOf(facts({ ...asked, hasDottedWords: true }))).toEqual({ phase: 'settling', changesAt: 11_500 })
    expect(phaseOf({ ...asked, now: 11_500, hasDottedWords: true })).toBe('over')
    expect(phaseOf({ ...asked, now: 11_500, hasDottedWords: true, hasSettledWords: false })).toBe('settling')
  })
})

describe('the voice that reads', () => {
  it('waits while the person speaks, pauses or is about to send', () => {
    const waitedFor: TurnPhase[] = ['speaking', 'pausing', 'settling', 'over']
    expect(waitedFor.map(voiceWaitsFor)).toEqual([true, true, true, true])
  })

  it('does not wait for a message that is kept, for an empty draft or when nothing sends by itself', () => {
    const readOver: (TurnPhase | null)[] = ['held', 'postponed', 'empty', null]
    expect(readOver.map(voiceWaitsFor)).toEqual([false, false, false, false])
  })
})

describe('the last moment a word can still arrive', () => {
  it('is a second after the sound ends, or after a word too faint to be a sound', () => {
    expect(noWordArrivesAfter(STOPPED_AT_10_000)).toBe(11_000)
    expect(noWordArrivesAfter({ ...STOPPED_AT_10_000, lastWordAt: 20_000 })).toBe(21_000)
  })

  it('does not wait for a noise to end', () => {
    expect(noWordArrivesAfter(FAN)).toBe(14_600)
  })

  it('has passed when nothing was heard', () => {
    expect(noWordArrivesAfter(SILENCE)).toBe(-Infinity)
  })
})

describe('when a sound counts from', () => {
  it('starts a count after a word or a long quiet', () => {
    expect(soundCountsFrom(SILENCE, 5_000)).toBe(5_000)
    expect(soundCountsFrom(STOPPED_AT_10_000, 11_000)).toBe(11_000)
    expect(soundCountsFrom({ ...SILENCE, soundSince: 1_000, quietSince: 2_000 }, 5_000)).toBe(5_000)
  })

  it('goes on with the count of the noises just before it, such as keys being typed', () => {
    expect(soundCountsFrom({ ...STOPPED_AT_10_000, soundSince: 11_000, quietSince: 11_200 }, 12_000)).toBe(11_000)
  })
})

describe('a new word', () => {
  it('is one more than before, not words that settled or were corrected', () => {
    expect(bringsNewWord('', 'fix')).toBe(true)
    expect(bringsNewWord('fix the', 'fix the title')).toBe(true)
    expect(bringsNewWord('fix the tile', 'fix the title')).toBe(false)
    expect(bringsNewWord('fix the title', '')).toBe(false)
  })
})
