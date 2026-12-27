import { ownVoiceChoice, type VoiceSetting } from '@/features/voice/lib/voice-storage'
import type { ProjectId } from '@/model/branded'

export function isSetOnProject(setting: VoiceSetting, projectId: ProjectId | null): boolean {
  return projectId !== null && ownVoiceChoice(setting, projectId) !== undefined
}

export function voiceSourceOf(setting: VoiceSetting, projectId: ProjectId | null, projectName: string | null): string {
  return isSetOnProject(setting, projectId) ? `set in ${projectName ?? 'this project'}` : 'the default'
}

export function talkSettingsPathOf(settings: readonly VoiceSetting[], projectId: ProjectId): string {
  const isSetHere = settings.some((setting) => isSetOnProject(setting, projectId))
  return isSetHere ? `/projects/${projectId}/settings/talk` : '/settings/talk'
}
