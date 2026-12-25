import { describe, expect, it } from 'vitest'
import { discussionCarriedTo, placeKey } from '@/features/principles/lib/library-place'

const running = (session: string): boolean => session === 's-1'

describe('moving through the library beside a discussion', () => {
  it('reads two addresses that differ only in the session as one place', () => {
    expect(placeKey({ path: '/principles', query: { session: 's-1' } })).toBe(placeKey({ path: '/principles', query: {} }))
    expect(placeKey({ path: '/principles', query: { view: 'manage' } })).not.toBe(placeKey({ path: '/principles', query: {} }))
  })

  it('carries the discussion to another place', () => {
    const from = { path: '/principles', query: { session: 's-1' } }

    expect(discussionCarriedTo(from, { path: '/principles/rust', query: {} }, running)).toBe('s-1')
    expect(discussionCarriedTo(from, { path: '/principles', query: { view: 'manage' } }, running)).toBe('s-1')
  })

  it('lets hiding, showing another one and an ended session through', () => {
    const from = { path: '/principles', query: { session: 's-1' } }

    expect(discussionCarriedTo(from, { path: '/principles', query: {} }, running)).toBeNull()
    expect(discussionCarriedTo(from, { path: '/principles/rust', query: { session: 's-2' } }, running)).toBeNull()
    expect(discussionCarriedTo({ path: '/principles', query: { session: 'gone' } }, { path: '/principles/rust', query: {} }, running)).toBeNull()
  })
})
