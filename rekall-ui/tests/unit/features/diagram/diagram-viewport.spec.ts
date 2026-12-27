import { describe, expect, it } from 'vitest'
import { fitCamera, isInView, MAX_SCALE, zoomAt } from '@/features/diagram/lib/viewport'
import { arrivalAngle, midpointAlong, smoothPath } from '@/features/diagram/lib/edge-path'
import { wrapText } from '@/features/diagram/lib/text-wrap'

describe('camera', () => {
  it('zooming keeps the point under the pointer still', () => {
    const camera = zoomAt({ x: 10, y: 20, k: 1 }, 2, { x: 110, y: 120 })
    const worldBefore = { x: (110 - 10) / 1, y: (120 - 20) / 1 }
    expect(worldBefore.x * camera.k + camera.x).toBeCloseTo(110)
    expect(worldBefore.y * camera.k + camera.y).toBeCloseTo(120)
    expect(zoomAt(camera, 100, { x: 0, y: 0 }).k).toBe(MAX_SCALE)
  })

  it('fitting centres the content and never magnifies a small diagram past 1.1', () => {
    const camera = fitCamera({ x: 100, y: 100, width: 200, height: 100 }, { width: 1000, height: 800 }, 40)
    expect(camera.k).toBe(1.1)
    expect(isInView(camera, { x: 100, y: 100, width: 200, height: 100 }, { width: 1000, height: 800 }, 39)).toBe(true)
  })
})

describe('edge paths', () => {
  it('a route stops short for the arrowhead and knows its arrival angle', () => {
    const route = [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }]
    expect(smoothPath(route, 6)).toMatch(/^M0\.0,0\.0L.*L94\.0,0\.0$/)
    expect(arrivalAngle(route)).toBe(0)
    expect(midpointAlong(route)).toEqual({ x: 50, y: 0 })
  })

  it('smooths a slanted route into one curve', () => {
    const route = [{ x: 0, y: 0 }, { x: 20, y: 50 }, { x: 80, y: 100 }]
    expect(smoothPath(route, 6)).toMatch(/^M0\.0,0\.0C[^LQ]*$/)
  })

  it('draws a right-angled route straight into its arrowhead', () => {
    const route = [{ x: 0, y: 0 }, { x: 80, y: 0 }, { x: 80, y: -500 }, { x: 160, y: -500 }]
    expect(smoothPath(route, 15)).toBe(
      'M0.0,0.0L40.0,0.0Q80.0,0.0 80.0,-40.0L80.0,-467.5Q80.0,-500.0 112.5,-500.0L145.0,-500.0'
    )
  })
})

describe('title wrapping', () => {
  it('keeps short titles whole and ends long ones with an ellipsis on the last line', () => {
    expect(wrapText('Receive order', 150, 12.5, 2)).toEqual(['Receive order'])
    const long = wrapText('Validate the order against the catalogue, the stock and the customer credit limit', 130, 12.5, 2)
    expect(long).toHaveLength(2)
    expect(long[1]!.endsWith('…')).toBe(true)
  })
})
