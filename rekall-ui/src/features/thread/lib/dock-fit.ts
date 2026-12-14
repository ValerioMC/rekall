export interface DockFitInput {
  readonly room: number
  readonly fixedWidth: number
  readonly segmentWidths: readonly number[]
  readonly moreWidth: number
}

function sum(widths: readonly number[]): number {
  return widths.reduce((total, width) => total + width, 0)
}

/** How many session segments the bar shows: all when they fit, else the most that fit beside `+N`, and never fewer than one. */
export function segmentsThatFit({ room, fixedWidth, segmentWidths, moreWidth }: DockFitInput): number {
  const available = room - fixedWidth
  if (segmentWidths.length === 0) return 0
  if (sum(segmentWidths) <= available) return segmentWidths.length
  for (let count = segmentWidths.length - 1; count > 1; count--) {
    if (sum(segmentWidths.slice(0, count)) + moreWidth <= available) return count
  }
  return 1
}
