import { describe, expect, it } from 'vitest'
import { componentMatches } from '@/features/project/lib/component-match'
import type { ProjectComponent } from '@/features/project/model/project-component'

const ledger = { name: 'ledger', folder: '/work/shop/billing/ledger', summary: 'Double-entry ledger' } as ProjectComponent

describe('filtering components', () => {
  it('matches the name, the folder or the summary, ignoring case', () => {
    expect(componentMatches(ledger, 'LEDG')).toBe(true)
    expect(componentMatches(ledger, 'billing')).toBe(true)
    expect(componentMatches(ledger, 'double-entry')).toBe(true)
    expect(componentMatches(ledger, 'search')).toBe(false)
  })

  it('lets everything through on a blank query', () => {
    expect(componentMatches(ledger, '   ')).toBe(true)
  })
})
