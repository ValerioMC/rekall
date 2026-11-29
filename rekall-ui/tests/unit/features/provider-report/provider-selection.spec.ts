import { describe, expect, it } from 'vitest'
import { providerAddressOf, providerSelectionOf, regrouped } from '@/features/provider-report/lib/provider-selection'
import { buildProviderReport } from '@/features/provider-report/lib/provider-report'

const { periods } = buildProviderReport({ tasks: [], steps: [], tallies: [], days: [] }, 'week', '2026-11-28')

describe('the provider selection', () => {
  it('reads all time by month from an address that names nothing, or an unknown grouping', () => {
    expect(providerSelectionOf({})).toEqual({ grouping: 'month', period: null })
    expect(providerSelectionOf({ grouping: 'day' })).toEqual({ grouping: 'month', period: null })
  })

  it('writes an address it reads back, leaving the period out under all time', () => {
    const picked = { grouping: 'week', period: '2026-11-23' } as const

    expect(providerSelectionOf(providerAddressOf(picked).query)).toEqual(picked)
    expect(providerAddressOf({ grouping: 'year', period: null }).query).toEqual({ grouping: 'year' })
  })

  it('keeps all time under a new grouping and moves a picked period to the latest', () => {
    expect(regrouped({ grouping: 'month', period: null }, 'week', periods).period).toBeNull()
    expect(regrouped({ grouping: 'month', period: '2026-10-01' }, 'week', periods)).toEqual({ grouping: 'week', period: '2026-11-23' })
  })
})
