import { APP_LOCALE, formatTimeOfDay } from '@/common/format/app-locale'

/** The time an entry happened: the hour on the day of `now`, the day and the hour on any other. */
export function entryTime(at: string, now: Date = new Date()): string {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return ''
  const time = formatTimeOfDay(date)
  if (date.toDateString() === now.toDateString()) return time
  return `${date.toLocaleDateString(APP_LOCALE, { day: 'numeric', month: 'short' })} · ${time}`
}
