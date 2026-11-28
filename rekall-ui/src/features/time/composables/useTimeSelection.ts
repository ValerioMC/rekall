import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { shiftAnchor } from '@/features/time/lib/period'
import { addressOf, rangeOf, selectionOf, type TimeSelection, type TimeView } from '@/features/time/lib/time-selection'

/** The Time screen's selection, held in the address so Back walks weeks, days and views. */
export function useTimeSelection() {
  const route = useRoute()
  const router = useRouter()
  const today = new Date()

  const selection = computed(() =>
    selectionOf(route.name === 'calendar' ? 'calendar' : 'report', route.query, today)
  )
  const range = computed(() => rangeOf(selection.value))

  function show(next: Partial<TimeSelection>): void {
    void router.push(addressOf({ ...selection.value, ...next }))
  }

  /** The calendar draws a month, so switching to it keeps the date and widens the stretch. */
  function showView(view: TimeView): void {
    show({ view, span: view === 'calendar' || selection.value.span === 'day' ? 'month' : selection.value.span })
  }

  function showWeekOf(date: Date): void {
    show({ view: 'report', span: 'week', date })
  }

  function showMonth(): void {
    show({ span: 'month' })
  }

  function showDay(date: Date): void {
    show({ span: 'day', date })
  }

  function shiftMonth(delta: number): void {
    show({ span: 'month', date: shiftAnchor('month', selection.value.date, delta) })
  }

  return { selection, range, showView, showWeekOf, showMonth, showDay, shiftMonth }
}
