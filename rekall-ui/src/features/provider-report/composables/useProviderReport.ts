import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useNow } from '@/composables/useNow'
import { buildProviderReport } from '@/features/provider-report/lib/provider-report'
import { providerAddressOf, providerSelectionOf, regrouped } from '@/features/provider-report/lib/provider-selection'
import type { ProviderReportInput } from '@/features/provider-report/model/provider-report'
import type { CalendarPeriod } from '@/features/time/lib/period'
import { utcToday } from '@/features/tokens/lib/token-trend'
import { useTokenUsageStore } from '@/features/tokens/store/tokenUsage.store'
import { useConsoleStore } from '@/stores/console.store'

/** The provider figures of the address in view, so Back walks groupings and periods. */
export function useProviderReport() {
  const catalog = useConsoleStore()
  const usage = useTokenUsageStore()
  const route = useRoute()
  const router = useRouter()
  const now = useNow(60_000)
  const today = computed(() => utcToday(new Date(now.value)))
  const input = computed<ProviderReportInput>(() => ({ tasks: catalog.tasks, steps: catalog.steps, tallies: usage.tallies, days: usage.days }))

  const selection = computed(() => providerSelectionOf(route.query))
  const report = computed(() => buildProviderReport(input.value, selection.value.grouping, today.value))
  const period = computed(() => report.value.periods.find((candidate) => candidate.start === selection.value.period))

  function showGrouping(grouping: CalendarPeriod): void {
    const periods = buildProviderReport(input.value, grouping, today.value).periods
    void router.push(providerAddressOf(regrouped(selection.value, grouping, periods)))
  }

  return { selection, report, period, showGrouping }
}
