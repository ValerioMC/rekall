import { vi } from 'vitest'
import type { Project, Task } from '@/features/catalog/model/catalog'
import type { Terminal } from '@/features/claude/model/terminal'
import type { TalkSubject } from '@/features/talk/model/talk'
import type { VoiceEvent, VoiceLanguage } from '@/features/voice/model/voice'
import type { ProjectId, TaskId } from '@/model/branded'
import { taskFixture } from '../../support/taskFixture'
import { chatSession } from '../chat/support'

export const TASK = 't-1' as TaskId
export const PROJECT = 'p-1' as ProjectId
export const ON_TASK: TalkSubject = { kind: 'task', taskId: TASK }
export const ON_KNOWLEDGE: TalkSubject = { kind: 'knowledge', projectId: PROJECT }

export function talkTask(over: Partial<Task> = {}): Task {
  return { ...taskFixture(TASK), code: 'RV-340', title: 'Improve the wrapup', anchor: 'task:RV-340', projectRepoFolder: '/code/vega', ...over }
}

export function talkProject(over: Partial<Project> = {}): Project {
  return { id: PROJECT, label: 'vega', taskKey: 'VG', title: 'Vega Platform', icon: 'rocket', iconImageVersion: null, repoFolder: '/code/vega', anchor: 'project:vega', ...over } as Project
}

/** A session on the project alone: its knowledge talk unless `over` says otherwise. */
export function projectSession(over: Partial<Terminal> = {}): Terminal {
  return chatSession({ taskId: null, taskCode: null, taskTitle: null, projectId: PROJECT, anchors: 'project:vega', mode: 'DISCUSS_KNOWLEDGE', ...over })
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
