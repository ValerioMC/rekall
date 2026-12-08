import type { LocationQuery } from 'vue-router'
import type { PlaceKind, PlaceName } from '@/common/shell/history-place'

/** The positions the trail keeps: older ones fall off as new ones are pushed. */
export const TRAIL_LENGTH = 50

export interface TrailAddress {
  readonly path: string
  readonly query: LocationQuery
}

/** `name` is what the place read as when visited, kept so a place deleted since still reads; null until it could be named. */
export interface TrailEntry {
  readonly position: number
  readonly address: TrailAddress
  readonly name: PlaceName | null
}

/**
 * The places of this window by their position in the browser's history stack, in order, and the
 * position the reader stands on. It only names and reaches entries: the router decides where the reader is.
 */
export interface TrailRecord {
  readonly current: number | null
  readonly entries: readonly TrailEntry[]
}

/** The recorded entries on each side of the current position, nearest first, and the one at it. */
export interface TrailReach {
  readonly back: readonly TrailEntry[]
  readonly here: TrailEntry | null
  readonly forward: readonly TrailEntry[]
}

const PLACE_KINDS: readonly PlaceKind[] = ['task', 'project', 'screen']

export const EMPTY_TRAIL: TrailRecord = { current: null, entries: [] }

/** A push drops every entry after its position, as the browser does, and the oldest beyond the cap. */
export function recordPush(record: TrailRecord, entry: TrailEntry): TrailRecord {
  const oldestKept = entry.position - TRAIL_LENGTH + 1
  const kept = record.entries.filter((existing) => existing.position < entry.position && existing.position >= oldestKept)
  return { current: entry.position, entries: [...kept, entry] }
}

export function recordReplace(record: TrailRecord, entry: TrailEntry): TrailRecord {
  const others = record.entries.filter((existing) => existing.position !== entry.position)
  const entries = [...others, entry].sort((left, right) => left.position - right.position)
  return { current: entry.position, entries }
}

export function recordPop(record: TrailRecord, position: number): TrailRecord {
  return { current: position, entries: record.entries }
}

/** Names the entries recorded before the catalog could name them. */
export function nameUnnamed(record: TrailRecord, nameOf: (address: TrailAddress) => PlaceName | null): TrailRecord {
  const entries = record.entries.map((entry) => (entry.name === null ? { ...entry, name: nameOf(entry.address) } : entry))
  return { current: record.current, entries }
}

export function reachOf(record: TrailRecord): TrailReach {
  const current = record.current
  if (current === null) return { back: [], here: null, forward: [] }
  return {
    back: record.entries.filter((entry) => entry.position < current).reverse(),
    here: record.entries.find((entry) => entry.position === current) ?? null,
    forward: record.entries.filter((entry) => entry.position > current)
  }
}

/** A stored record that does not parse, or does not have the record's shape, reads as an empty one. */
export function parseTrail(stored: string | null): TrailRecord {
  if (!stored) return EMPTY_TRAIL
  try {
    const candidate: unknown = JSON.parse(stored)
    return isTrailRecord(candidate) ? candidate : EMPTY_TRAIL
  } catch {
    return EMPTY_TRAIL
  }
}

function isTrailRecord(candidate: unknown): candidate is TrailRecord {
  if (!isObject(candidate)) return false
  const currentIsValid = candidate.current === null || Number.isInteger(candidate.current)
  return currentIsValid && Array.isArray(candidate.entries) && candidate.entries.every(isTrailEntry)
}

function isTrailEntry(candidate: unknown): candidate is TrailEntry {
  if (!isObject(candidate) || !Number.isInteger(candidate.position) || !isObject(candidate.address)) return false
  const addressIsValid = typeof candidate.address.path === 'string' && isLocationQuery(candidate.address.query)
  return addressIsValid && (candidate.name === null || isPlaceName(candidate.name))
}

function isPlaceName(candidate: unknown): candidate is PlaceName {
  if (!isObject(candidate) || typeof candidate.title !== 'string') return false
  const contextIsValid = candidate.context === null || typeof candidate.context === 'string'
  return contextIsValid && PLACE_KINDS.some((kind) => kind === candidate.kind)
}

function isLocationQuery(candidate: unknown): candidate is LocationQuery {
  if (!isObject(candidate)) return false
  return Object.values(candidate).every(
    (value) => isQueryValue(value) || (Array.isArray(value) && value.every(isQueryValue))
  )
}

function isQueryValue(value: unknown): boolean {
  return value === null || typeof value === 'string'
}

function isObject(candidate: unknown): candidate is Record<string, unknown> {
  return typeof candidate === 'object' && candidate !== null && !Array.isArray(candidate)
}
