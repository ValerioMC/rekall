<script setup lang="ts">
import { computed } from 'vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import ProjectChoiceRow from '@/features/voice/components/ProjectChoiceRow.vue'
import { useProjectVoiceChoice } from '@/features/voice/composables/useProjectVoiceChoice'
import { isAutoSendOn, readSendingPause, type VoiceSwitch } from '@/features/voice/lib/voice-storage'
import { SENDING_PAUSES } from '@/features/voice/model/speech'
import type { ProjectId } from '@/model/branded'

const SWITCH_OPTIONS = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' }
] as const

const PAUSE_OPTIONS = SENDING_PAUSES.map((value) => ({ value, label: `${value} s` }))

const props = defineProps<{ projectId: ProjectId }>()

const autoSend = useProjectVoiceChoice('autoSend', () => props.projectId)
const pause = useProjectVoiceChoice('pause', () => props.projectId)
const inheritedAutoSend = computed<VoiceSwitch>(() => (isAutoSendOn() ? 'on' : 'off'))
const inheritedPause = computed(() => readSendingPause())
const sends = computed(() => isAutoSendOn(props.projectId))
</script>

<template>
  <FormPanel title="When you stop speaking" aria-label="When you stop speaking">
    <ProjectChoiceRow
      v-model="autoSend"
      label="Send by itself after a pause"
      hint="Talk sends what you said without a key."
      :options="SWITCH_OPTIONS"
      :inherited="inheritedAutoSend"
      data-testid="project-voice-auto-send"
    />
    <ProjectChoiceRow
      v-model="pause"
      label="Pause before sending"
      hint="Counted from your last word."
      :options="PAUSE_OPTIONS"
      :inherited="inheritedPause"
      :disabled="!sends"
      data-testid="project-voice-pause"
    />
  </FormPanel>
</template>
