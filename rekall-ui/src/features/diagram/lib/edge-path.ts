import type { Point } from './viewport'

const CORNER_RADIUS = 40

export function smoothPath(points: readonly Point[], endInset = 0, startInset = 0): string {
  if (points.length < 2) return ''
  const shortened = endInset > 0 ? shortenEnd(points, endInset) : [...points]
  const route = startInset > 0 ? shortenEnd([...shortened].reverse(), startInset).reverse() : shortened
  const [first] = route
  if (!first) return ''
  if (route.length === 2) return `M${fmt(first)}L${fmt(route[1]!)}`
  return runsAlongTheAxes(route) ? roundedPath(route) : splinePath(route)
}

function runsAlongTheAxes(route: readonly Point[]): boolean {
  return route.slice(1).every((point, index) => point.x === route[index]!.x || point.y === route[index]!.y)
}

function roundedPath(route: readonly Point[]): string {
  let path = `M${fmt(route[0]!)}`
  for (let index = 1; index < route.length - 1; index += 1) {
    const before = route[index - 1]!
    const corner = route[index]!
    const after = route[index + 1]!
    const radius = Math.min(CORNER_RADIUS, distance(before, corner) / 2, distance(corner, after) / 2)
    path += `L${fmt(towards(corner, before, radius))}Q${fmt(corner)} ${fmt(towards(corner, after, radius))}`
  }
  return `${path}L${fmt(route[route.length - 1]!)}`
}

function splinePath(route: readonly Point[]): string {
  let path = `M${fmt(route[0]!)}`
  for (let index = 0; index < route.length - 1; index += 1) {
    const p0 = route[index - 1] ?? route[index]!
    const p1 = route[index]!
    const p2 = route[index + 1]!
    const p3 = route[index + 2] ?? p2
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }
    path += `C${fmt(c1)} ${fmt(c2)} ${fmt(p2)}`
  }
  return path
}

/** The angle, in degrees, the route leaves its first point with, turned to point back out. */
export function departureAngle(points: readonly Point[]): number {
  return arrivalAngle([...points].reverse())
}

/** The angle, in degrees, the route arrives at its last point with. */
export function arrivalAngle(points: readonly Point[]): number {
  const last = points[points.length - 1]
  const before = points[points.length - 2]
  if (!last || !before) return 0
  return (Math.atan2(last.y - before.y, last.x - before.x) * 180) / Math.PI
}

/** The point halfway along the route by length: where an unlabelled edge's hover label goes. */
export function midpointAlong(points: readonly Point[]): Point | null {
  if (points.length === 0) return null
  const lengths = points.slice(1).map((point, index) => distance(points[index]!, point))
  let remaining = lengths.reduce((sum, length) => sum + length, 0) / 2
  for (let index = 0; index < lengths.length; index += 1) {
    const length = lengths[index]!
    if (remaining <= length && length > 0) {
      const from = points[index]!
      const to = points[index + 1]!
      const t = remaining / length
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
    }
    remaining -= length
  }
  return points[points.length - 1] ?? null
}

function shortenEnd(points: readonly Point[], inset: number): Point[] {
  const route = [...points]
  const last = route[route.length - 1]!
  const before = route[route.length - 2]!
  const length = distance(before, last)
  if (length <= inset) return route
  route[route.length - 1] = towards(before, last, length - inset)
  return route
}

function towards(from: Point, to: Point, travel: number): Point {
  const length = distance(from, to)
  if (length === 0) return from
  const t = travel / length
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

function fmt(point: Point): string {
  return `${point.x.toFixed(1)},${point.y.toFixed(1)}`
}
