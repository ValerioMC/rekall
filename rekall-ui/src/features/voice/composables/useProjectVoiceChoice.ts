import type { WritableComputedRef } from 'vue'
import { useVoiceChoice } from '@/features/voice/composables/useVoiceChoice'
import { forgetVoiceChoice, ownVoiceChoice, saveVoiceChoice, type VoiceChoices, type VoiceSetting } from '@/features/voice/lib/voice-storage'
import type { ProjectId } from '@/model/branded'

export type ProjectChoice<Value extends string> = Value | 'default'

export function useProjectVoiceChoice<Setting extends VoiceSetting>(
  setting: Setting,
  projectId: () => ProjectId,
  save: (choice: VoiceChoices[Setting]) => boolean = (choice) => saveVoiceChoice(setting, choice, projectId())
): WritableComputedRef<ProjectChoice<VoiceChoices[Setting]>> {
  return useVoiceChoice<ProjectChoice<VoiceChoices[Setting]>>(
    () => ownVoiceChoice(setting, projectId()) ?? 'default',
    (choice) => (choice === 'default' ? forgetVoiceChoice(setting, projectId()) : save(choice as VoiceChoices[Setting]))
  )
}
