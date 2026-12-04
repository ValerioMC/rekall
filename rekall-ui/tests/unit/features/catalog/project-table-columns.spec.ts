import { describe, expect, it } from 'vitest'
import { anchorTrack } from '@/features/catalog/lib/project-table-columns'

describe('the anchor track of a projects table', () => {
  it('is wide enough for the longest anchor to read whole', () => {
    const track = anchorTrack(['project:cli', 'project:observability-stack'], true)

    expect(track).toBe(`${Math.ceil('project:observability-stack'.length * 6.8 + 30)}px`)
  })

  it('never goes below the shortest or above the longest width', () => {
    expect(anchorTrack(['project:a'], true)).toBe('120px')
    expect(anchorTrack(['project:' + 'x'.repeat(80)], true)).toBe('260px')
  })

  it('is the flexible company column when the table shows the company, not the anchor', () => {
    expect(anchorTrack(['project:vega'], false)).toBe('minmax(120px,1.1fr)')
  })
})
