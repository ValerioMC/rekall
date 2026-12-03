import { dateKey } from '@/features/time/lib/month-grid'
import { shiftAnchor, type ReportPeriod } from '@/features/time/lib/period'

export type DateTransitionName = 'route-pane' | 'date-step-next' | 'date-step-prev'

/** Uses a directional settle only when stepping directly to the previous or next day, week or month. */
export function dateStepTransition(period: ReportPeriod, from: Date, to: Date): DateTransitionName {
  if (period === 'month') {
    const delta = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth())
    if (delta === 1) return 'date-step-next'
    if (delta === -1) return 'date-step-prev'
    return 'route-pane'
  }
  const target = dateKey(to)
  if (dateKey(shiftAnchor(period, from, 1)) === target) return 'date-step-next'
  if (dateKey(shiftAnchor(period, from, -1)) === target) return 'date-step-prev'
  return 'route-pane'
}
