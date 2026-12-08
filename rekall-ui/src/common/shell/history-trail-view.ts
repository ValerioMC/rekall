import type { Place } from '@/common/shell/history-place'

/** The trail shows this many places on each side of the current one; the far end is cut into one line. */
export const PLACES_SHOWN_PER_SIDE = 8

export interface PositionedPlace {
  readonly position: number
  readonly place: Place
}

export interface TrailSides {
  readonly back: readonly PositionedPlace[]
  readonly here: PositionedPlace | null
  readonly forward: readonly PositionedPlace[]
}

/** `distance` is how many browser entries away the place is: negative back, zero for the current place. */
export interface TrailRow extends PositionedPlace {
  readonly distance: number
}

/** The rows oldest first, and how many places each side holds beyond them. */
export interface TrailView {
  readonly rows: readonly TrailRow[]
  readonly olderCut: number
  readonly aheadCut: number
}

export function trailViewOf(sides: TrailSides): TrailView {
  const here = sides.here
  if (here === null) return { rows: [], olderCut: 0, aheadCut: 0 }
  const rowOf = (entry: PositionedPlace): TrailRow => ({ ...entry, distance: entry.position - here.position })
  const backShown = sides.back.slice(0, PLACES_SHOWN_PER_SIDE).reverse()
  const forwardShown = sides.forward.slice(0, PLACES_SHOWN_PER_SIDE)
  return {
    rows: [...backShown, here, ...forwardShown].map(rowOf),
    olderCut: sides.back.length - backShown.length,
    aheadCut: sides.forward.length - forwardShown.length
  }
}

/** The current place and a place deleted since are listed but cannot be jumped to. */
export function isPickable(row: TrailRow): boolean {
  return row.distance !== 0 && !row.place.gone
}

export function distanceLabel(distance: number): string {
  if (distance === 0) return 'here'
  return distance < 0 ? `${-distance} back` : `${distance} ahead`
}

export function spokenRow(row: TrailRow): string {
  const { title } = row.place
  if (row.distance === 0) return `${title}, current place`
  const away = `${placesCount(Math.abs(row.distance))} ${row.distance < 0 ? 'back' : 'ahead'}`
  if (row.place.gone) return `${title}, deleted, ${away}, unavailable`
  return `${row.distance < 0 ? 'Back' : 'Forward'} to ${title}, ${away}`
}

export function trailKeyLabel(sides: TrailSides): string {
  return `History, ${placesCount(sides.back.length)} back, ${sides.forward.length} ahead`
}

function placesCount(count: number): string {
  return `${count} place${count === 1 ? '' : 's'}`
}
