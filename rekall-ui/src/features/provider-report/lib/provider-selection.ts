import type { ProviderReportPeriod } from '@/features/provider-report/model/provider-report'
import type { CalendarPeriod } from '@/features/time/lib/period'

export const PROVIDER_GROUPINGS: readonly Readonly<{ value: CalendarPeriod; label: string }>[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' }
]

/** What the provider figures show: how periods are grouped, and the one in view; no period means all time. */
export interface ProviderSelection {
  readonly grouping: CalendarPeriod
  readonly period: string | null
}

export type ProviderQuery = Readonly<Record<string, unknown>>

export interface ProviderAddress {
  readonly name: 'provider-report'
  readonly query: Readonly<Record<string, string>>
}

export function providerSelectionOf(query: ProviderQuery): ProviderSelection {
  const grouping = PROVIDER_GROUPINGS.find((choice) => choice.value === query.grouping)?.value ?? 'month'
  return { grouping, period: typeof query.period === 'string' ? query.period : null }
}

export function providerAddressOf({ grouping, period }: ProviderSelection): ProviderAddress {
  return { name: 'provider-report', query: period === null ? { grouping } : { grouping, period } }
}

/** A new grouping keeps all time in view, and otherwise opens its latest period. */
export function regrouped(
  selection: ProviderSelection,
  grouping: CalendarPeriod,
  periods: readonly ProviderReportPeriod[]
): ProviderSelection {
  return { grouping, period: selection.period === null ? null : (periods[0]?.start ?? null) }
}
