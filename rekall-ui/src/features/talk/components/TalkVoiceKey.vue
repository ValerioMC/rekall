<script setup lang="ts">
import { computed } from 'vue'
import { useProjectTitle } from '@/composables/useProjectTitle'
import TalkSpeaker from '@/features/talk/components/TalkSpeaker.vue'
import { nativeSpeech } from '@/features/voice/api/speech.api'
import { isSetOnProject, voiceSourceOf } from '@/features/voice/lib/voice-source'
import { isReadAloudOn, saveReadAloud } from '@/features/voice/lib/voice-storage'
import type { ProjectId } from '@/model/branded'
import { useToastStore } from '@/stores/toast.store'

const props = defineProps<{ projectId: ProjectId }>()

const toasts = useToastStore()
const canSpeak = nativeSpeech() !== null
const projectName = useProjectTitle(() => props.projectId)
const isOn = computed(() => isReadAloudOn(props.projectId))
const isSetHere = computed(() => isSetOnProject('readAloud', props.projectId))
const label = computed(() => {
  const source = voiceSourceOf('readAloud', props.projectId, projectName.value)
  const here = isSetHere.value ? ' here' : ''
  return isOn.value
    ? `Answers are read aloud, ${source}. Click to silence them${here}`
    : `Answers are not read aloud, ${source}. Click to hear them${here}`
})

function toggle(): void {
  if (!saveReadAloud(!isOn.value, isSetHere.value ? props.projectId : null)) toasts.notifyError('Could not save your choice')
}
</script>

<template>
  <button v-if="canSpeak" type="button" class="focus-ring" :title="label" :aria-label="label" :aria-pressed="isOn" data-testid="talk-voice" @click="toggle">
    <TalkSpeaker :state="isOn ? 'on' : 'off'" class="size-4" />
  </button>
</template>
