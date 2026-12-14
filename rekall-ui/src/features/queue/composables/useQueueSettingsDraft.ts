import { computed, onUnmounted, ref, watch, type Ref } from 'vue'
import { DEFAULT_CEILING_PERCENT, type RunQueue, type RunQueueSettings } from '@/features/queue/model/runQueue'

const SETTINGS_DEBOUNCE_MS = 350

export interface QueueSettingsDraft {
  readonly ceilingOn: Ref<boolean>
  readonly ceiling: Ref<number>
  readonly autoSwitchProvider: Ref<boolean>
  readonly skipPermissions: Ref<boolean>
  readonly model: Ref<string>
  readonly effort: Ref<string>
  readonly sessionKind: Ref<string>
  readonly parallelSessions: Ref<string>
  /** Waits for a save already on its way, or saves now: what a start must do before it starts. */
  readonly settle: () => Promise<void>
}

/**
 * The run queue's settings as the panel edits them. Each change saves on its own after a short
 * pause, so they apply to the next session even while a queue runs; closing the panel flushes one
 * still waiting. A failed save is reported, never thrown at the control that caused it.
 */
export function useQueueSettingsDraft(
  queue: Ref<RunQueue>,
  save: (settings: RunQueueSettings) => Promise<void>,
  report: (error: unknown) => void
): QueueSettingsDraft {
  const ceilingOn = ref(queue.value.ceilingPercent !== null)
  const ceiling = ref(queue.value.ceilingPercent ?? DEFAULT_CEILING_PERCENT)
  const switchDraft = ref<boolean | null>(null)
  const autoSwitchProvider = computed({
    get: () => switchDraft.value ?? queue.value.autoSwitchProvider,
    set: (value: boolean) => { switchDraft.value = value }
  })
  const skipPermissions = ref(queue.value.skipPermissions)
  const model = ref<string>(queue.value.model ?? 'default')
  const effort = ref<string>(queue.value.effort ?? 'default')
  const sessionKind = ref<string>(queue.value.sessionKind)
  const parallelSessions = ref<string>(String(queue.value.parallelSessions))

  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: Promise<void> | null = null

  function saveNow(): Promise<void> {
    clearTimeout(timer)
    timer = undefined
    const settings: RunQueueSettings = {
      ceilingPercent: ceilingOn.value ? ceiling.value : null,
      autoSwitchProvider: autoSwitchProvider.value,
      skipPermissions: skipPermissions.value,
      model: model.value === 'default' ? null : model.value,
      effort: effort.value === 'default' ? null : effort.value,
      sessionKind: sessionKind.value === 'CHAT' ? 'CHAT' : 'TERMINAL',
      parallelSessions: Number(parallelSessions.value) || 1
    }
    const saving = (pending ? pending.then(() => save(settings)) : save(settings))
      .catch(report)
      .finally(() => {
        if (pending === saving) pending = null
      })
    pending = saving
    return saving
  }

  watch([ceilingOn, ceiling, switchDraft, skipPermissions, model, effort, sessionKind, parallelSessions], () => {
    clearTimeout(timer)
    timer = setTimeout(() => void saveNow(), SETTINGS_DEBOUNCE_MS)
  })

  onUnmounted(() => {
    if (timer) void saveNow()
  })

  return {
    ceilingOn,
    ceiling,
    autoSwitchProvider,
    skipPermissions,
    model,
    effort,
    sessionKind,
    parallelSessions,
    settle: () => timer ? saveNow() : pending ?? saveNow()
  }
}
