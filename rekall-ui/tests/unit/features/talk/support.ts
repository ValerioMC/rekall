import { vi } from 'vitest'
import type { Task } from '@/features/catalog/model/catalog'
import type { VoiceEvent, VoiceLanguage } from '@/features/voice/model/voice'
import type { TaskId } from '@/model/branded'
import { taskFixture } from '../../support/taskFixture'

export const TASK = 't-1' as TaskId

export function talkTask(over: Partial<Task> = {}): Task {
  return { ...taskFixture(TASK), code: 'RV-340', title: 'Improve the wrapup', anchor: 'task:RV-340', projectRepoFolder: '/code/vega', ...over }
}

/** Stands in for the desktop app's microphone: `emit` is what the speech framework says to the running dictation. */
export function installVoice() {
  let receive: ((event: VoiceEvent) => void) | null = null
  const startVoice = vi.fn(async (_language: VoiceLanguage, onEvent: (event: VoiceEvent) => void) => {
    receive = onEvent
  })
  const stopVoice = vi.fn(async () => undefined)
  window.rekallDesktop = { pickFolder: async () => null, startVoice, stopVoice }
  return { startVoice, stopVoice, emit: (event: VoiceEvent) => receive?.(event) }
}
