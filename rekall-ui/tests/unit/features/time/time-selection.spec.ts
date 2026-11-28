import { describe, expect, it } from 'vitest'
import { addressOf, selectionOf } from '@/features/time/lib/time-selection'

const today = new Date(2026, 10, 28)

describe('selectionOf', () => {
  it('opens the report on the week in progress and the calendar on its month', () => {
    expect(selectionOf('report', {}, today)).toEqual({ view: 'report', span: 'week', date: today })
    expect(selectionOf('calendar', {}, today)).toEqual({ view: 'calendar', span: 'month', date: today })
  })

  it('reads the stretch and the date the address names', () => {
    expect(selectionOf('report', { span: 'month', date: '2026-09-07' }, today)).toEqual({
      view: 'report',
      span: 'month',
      date: new Date(2026, 8, 7)
    })
    expect(selectionOf('calendar', { span: 'day', date: '2026-09-07' }, today).span).toBe('day')
  })

  it('ignores a date and a stretch it cannot read', () => {
    expect(selectionOf('report', { span: 'decade', date: 'yesterday' }, today)).toEqual({ view: 'report', span: 'week', date: today })
  })
})

describe('addressOf', () => {
  it('writes an address that reads back as the same selection', () => {
    const selection = { view: 'report', span: 'day', date: new Date(2026, 0, 5) } as const

    const address = addressOf(selection)

    expect(address).toEqual({ name: 'report', query: { span: 'day', date: '2026-01-05' } })
    expect(selectionOf(address.name, address.query, today)).toEqual(selection)
  })
})
