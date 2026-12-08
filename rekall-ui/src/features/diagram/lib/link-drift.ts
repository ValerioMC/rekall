import type { DiagramDrift, DiagramDriftSummary, LinkDrift, LinkDriftKind, SourceLocation } from '@/features/diagram/model/diagram'

type DriftStanding = Pick<DiagramDriftSummary, 'status' | 'canRelinkLines'>

/**
 * How far a diagram's code links moved, read the way a developer acts on it: lines that only
 * shifted, code inside a span that changed, or a link that points at nothing any more.
 */

export type DriftTone = 'shifted' | 'changed' | 'broken'

export const DRIFT_LABEL: Readonly<Record<DriftTone, string>> = { shifted: 'Lines shifted', changed: 'Code changed', broken: 'Link broken' }

const SEVERITY: Readonly<Record<DriftTone, number>> = { shifted: 1, changed: 2, broken: 3 }

/** The drifted links of one sheet, by the element key they belong to. */
export type SheetDrift = ReadonlyMap<string, readonly LinkDrift[]>

export function toneOf(kind: LinkDriftKind): DriftTone | null {
  if (kind.type === 'FRESH') return null
  if (kind.type === 'SHIFTED') return 'shifted'
  if (kind.type === 'MODIFIED') return 'changed'
  return 'broken'
}

export function worstTone(tones: Iterable<DriftTone | null>): DriftTone | null {
  let worst: DriftTone | null = null
  for (const tone of tones) {
    if (tone !== null && (worst === null || SEVERITY[tone] > SEVERITY[worst])) worst = tone
  }
  return worst
}

export function driftOnSheet(drift: DiagramDrift | null, sheet: number): SheetDrift {
  const byKey = new Map<string, LinkDrift[]>()
  for (const link of drift?.driftedLinks ?? []) {
    if (link.sheet === sheet) byKey.set(link.key, [...(byKey.get(link.key) ?? []), link])
  }
  return byKey
}

export function keyTone(drift: SheetDrift, key: string): DriftTone | null {
  return worstTone((drift.get(key) ?? []).map((link) => toneOf(link.kind)))
}

export function fileTone(drift: SheetDrift, file: string): DriftTone | null {
  return worstTone([...drift.values()].flat().filter((link) => link.file === file).map((link) => toneOf(link.kind)))
}

/** What became of the `sourceIndex`-th link of `key`, or null when it still matches the code. */
export function linkDriftOf(drift: SheetDrift, key: string, sourceIndex: number): LinkDrift | null {
  return drift.get(key)?.find((link) => link.sourceIndex === sourceIndex) ?? null
}

/** Where the cited lines are today: a shifted span at its new lines, any other at the lines stored. */
export function liveSource(source: SourceLocation, drift: LinkDrift | null): SourceLocation {
  if (drift?.kind.type === 'SHIFTED') return { ...source, startLine: drift.kind.startLine, endLine: drift.kind.endLine }
  return source
}

/** A diagram is named by the drift a reader can act on: only shifted lines are repaired without a session. */
export function standingTone(drift: DriftStanding | null): DriftTone | null {
  if (drift?.status !== 'DRIFTED') return null
  return drift.canRelinkLines ? 'shifted' : 'changed'
}
