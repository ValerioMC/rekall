import type { MilestoneEntry, MilestoneKind } from '../model/thread-entry'

export type GlyphTone = 'session' | 'safe' | 'warn' | 'filed' | 'muted'

const GLYPH: Readonly<Record<MilestoneKind, { name: 'start' | 'claim' | 'accept' | 'back' | 'decision' | 'fork' | 'wrap'; tone: GlyphTone }>> = {
  stepStarted: { name: 'start', tone: 'session' },
  stepClaimed: { name: 'claim', tone: 'session' },
  stepAccepted: { name: 'accept', tone: 'safe' },
  stepSentBack: { name: 'back', tone: 'warn' },
  decision: { name: 'decision', tone: 'muted' },
  deviation: { name: 'fork', tone: 'muted' },
  wrapup: { name: 'wrap', tone: 'filed' }
}

const ORDINAL: Readonly<Record<number, string>> = { 2: 'second', 3: 'third', 4: 'fourth' }

export function milestoneGlyph(entry: MilestoneEntry): { name: string; tone: GlyphTone } {
  return GLYPH[entry.kind]
}

/** What the milestone says, in the words the person reads it by. */
export function milestoneHeadline(entry: MilestoneEntry): string {
  const step = entry.stepNumber ?? ''
  switch (entry.kind) {
    case 'stepStarted':
      return `Step ${step} started`
    case 'stepClaimed':
      return `Step ${step} claimed`
    case 'stepAccepted':
      return `You accepted step ${step}`
    case 'stepSentBack':
      return `You sent step ${step} back`
    case 'decision':
      return 'Decision'
    case 'deviation':
      return 'Deviation'
    case 'wrapup':
      return 'Wrapup written'
  }
}

/** "second pass" on a step started again after it was sent back; nothing on a first pass. */
export function passNote(entry: MilestoneEntry): string | null {
  if (entry.kind !== 'stepStarted' || entry.pass === null || entry.pass < 2) return null
  const ordinal = ORDINAL[entry.pass]
  return ordinal ? `${ordinal} pass` : `pass ${entry.pass}`
}
