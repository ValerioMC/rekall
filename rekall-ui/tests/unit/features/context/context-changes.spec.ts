import { describe, expect, it } from 'vitest'
import { contextChanges } from '@/features/context/lib/context-changes'
import { contextShares } from '@/features/context/lib/context-shares'
import type { ContextSize } from '@/features/context/model/context'

function sharesOf(counts: readonly number[]) {
  const size: ContextSize = {
    parts: counts.map((characters, index) => ({ label: `Part ${index}`, characters, reference: false, pieces: [] })),
    characters: counts.reduce((total, count) => total + count, 0),
    estimatedTokens: 1000
  }
  return contextShares(size, 5)
}

describe('context changes', () => {
  it('matches ranked rows by identity and catches a change below the displayed precision', () => {
    const previous = sharesOf([8001, 8002])
    const current = sharesOf([8003, 8002])
    const changes = contextChanges(12_400, 12_401, previous, current)

    expect(changes.total).toBe(true)
    expect(changes.measures).toBe(true)
    expect([...changes.rows]).toEqual([[current[0]!.key, 'update']])
  })

  it('cues a ranked entrant and the Others aggregate that lost it', () => {
    const previous = sharesOf([600, 500, 400, 300, 200, 100])
    const current = sharesOf([600, 500, 400, 300, 200, 350])
    const changes = contextChanges(1000, 1000, previous, current)

    expect([...changes.rows]).toEqual([[current[3]!.key, 'enter'], ['others', 'update']])
  })

  it('keys equal labels without using their ranked positions', () => {
    const parts = [400, 800].map((characters) => ({ label: 'Note: Same title', characters, reference: false, pieces: [] }))
    const initial = contextShares({ parts, characters: 1200, estimatedTokens: 343 }, 5)
    const reordered = contextShares({
      parts: [{ ...parts[0]!, characters: 900 }, parts[1]!], characters: 1700, estimatedTokens: 486
    }, 5)

    expect(initial[0]!.key).not.toBe(initial[1]!.key)
    expect(reordered.map((share) => share.key)).toEqual(initial.map((share) => share.key).reverse())
  })
})
