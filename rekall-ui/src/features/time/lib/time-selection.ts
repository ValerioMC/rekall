import { dateKey } from '@/features/time/lib/month-grid'
import { periodRange, type PeriodRange } from '@/features/time/lib/period'

export type TimeView = 'report' | 'calendar'
export type TimeSpan = 'week' | 'month' | 'day'

/** What the Time screen is looking at: a view, how long a stretch, and a date inside it. */
export interface TimeSelection {
  readonly view: TimeView
  readonly span: TimeSpan
  readonly date: Date
}

export type TimeQuery = Readonly<Record<string, unknown>>

export interface TimeAddress {
  readonly name: TimeView
  readonly query: Readonly<Record<string, string>>
}

function dateIn(query: TimeQuery, fallback: Date): Date {
  const match = typeof query.date === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(query.date) : null
  if (!match) return fallback
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

function spanIn(query: TimeQuery, view: TimeView): TimeSpan {
  if (query.span === 'day') return 'day'
  if (view === 'calendar') return 'month'
  return query.span === 'month' ? 'month' : 'week'
}

/** The report opens on the week in progress and the calendar on the month, unless the address says otherwise. */
export function selectionOf(view: TimeView, query: TimeQuery, today: Date): TimeSelection {
  return { view, span: spanIn(query, view), date: dateIn(query, today) }
}

export function addressOf(selection: TimeSelection): TimeAddress {
  return { name: selection.view, query: { span: selection.span, date: dateKey(selection.date) } }
}

export function rangeOf(selection: TimeSelection): PeriodRange {
  return periodRange(selection.span, selection.date)
}
