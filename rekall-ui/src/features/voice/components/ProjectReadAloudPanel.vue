<script setup lang="ts">
import { computed } from 'vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import ProjectChoiceRow from '@/features/voice/components/ProjectChoiceRow.vue'
import ProjectVoiceRow from '@/features/voice/components/ProjectVoiceRow.vue'
import { useProjectVoiceChoice } from '@/features/voice/composables/useProjectVoiceChoice'
import { isReadAloudOn, readSpeechSpeed, type VoiceSwitch } from '@/features/voice/lib/voice-storage'
import { SPEECH_SPEEDS } from '@/features/voice/model/speech'
import type { ProjectId } from '@/model/branded'

const SWITCH_OPTIONS = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' }
] as const

const props = defineProps<{ projectId: ProjectId }>()

const readAloud = useProjectVoiceChoice('readAloud', () => props.projectId)
const speed = useProjectVoiceChoice('speed', () => props.projectId)
const inheritedReadAloud = computed<VoiceSwitch>(() => (isReadAloudOn() ? 'on' : 'off'))
const inheritedSpeed = computed(() => readSpeechSpeed())
const reads = computed(() => isReadAloudOn(props.projectId))
</script>

<template>
  <FormPanel title="When the answer arrives" aria-label="When the answer arrives">
    <ProjectChoiceRow
      v-model="readAloud"
      label="Read the answer aloud"
      hint="Code, tables and links stay on the screen."
      :options="SWITCH_OPTIONS"
      :inherited="inheritedReadAloud"
      data-testid="project-voice-read-aloud"
    />
    <ProjectVoiceRow :project-id="projectId" :disabled="!reads" />
    <ProjectChoiceRow
      v-model="speed"
      label="Speed"
      hint="How fast the voice reads."
      :options="SPEECH_SPEEDS"
      :inherited="inheritedSpeed"
      :disabled="!reads"
      data-testid="project-voice-speed"
    />
  </FormPanel>
</template>
