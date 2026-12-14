import { isConsoleStreamOpen } from '@/common/stream/consoleEventStream'
import { listenForStepRecovery } from '@/features/steps/composables/useStepStream'

/**
 * Rereads the saved checklists when the live feed is ready or reports a gap, and once now if it
 * is ready already. Signals that arrive during a read share it and cause one more read after it.
 * A failed read is reported and the checklists stay as they were. Returns the stop function.
 */
export function startChecklistRecovery(
  reconcile: () => Promise<void>,
  report: (caught: unknown) => void
): () => void {
  let reading = false
  let signalledWhileReading = false
  let stopped = false

  async function recover(): Promise<void> {
    if (reading) {
      signalledWhileReading = true
      return
    }
    reading = true
    try {
      await reconcile()
    } catch (caught) {
      report(caught)
    } finally {
      reading = false
    }
    if (signalledWhileReading && !stopped) {
      signalledWhileReading = false
      await recover()
    }
  }

  const stopListening = listenForStepRecovery(() => void recover())
  if (isConsoleStreamOpen()) void recover()

  return () => {
    stopped = true
    stopListening()
  }
}
