import { describe, expect, it } from 'vitest'
import { segmentsThatFit } from '@/features/thread/lib/dock-fit'

const MORE = 48

function fit(room: number, segmentWidths: number[], fixedWidth = 0): number {
  return segmentsThatFit({ room, fixedWidth, segmentWidths, moreWidth: MORE })
}

describe('segmentsThatFit', () => {
  it('shows every session when they all fit without +N', () => {
    expect(fit(600, [200, 200, 200])).toBe(3)
  })

  it('folds the last session into +N when one does not fit', () => {
    expect(fit(500, [200, 200, 200])).toBe(2)
  })

  it('folds several sessions when the bar is narrow', () => {
    expect(fit(300, [200, 200, 200, 200])).toBe(1)
    expect(fit(700, [200, 200, 200, 200])).toBe(3)
  })

  it('leaves room for +N, so one more session folds', () => {
    expect(fit(420, [200, 200, 200])).toBe(1)
    expect(fit(450, [200, 200, 200])).toBe(2)
  })

  it('counts the fixed segments against the room', () => {
    expect(fit(600, [200, 200, 200], 150)).toBe(2)
  })

  it('always shows a single session, however narrow', () => {
    expect(fit(10, [200])).toBe(1)
  })

  it('shows at least one session when even one does not fit beside +N', () => {
    expect(fit(100, [200, 200])).toBe(1)
  })

  it('shows nothing when there are no sessions', () => {
    expect(fit(600, [])).toBe(0)
  })
})
