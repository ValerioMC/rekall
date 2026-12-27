<script setup lang="ts">
import { computed, watch } from 'vue'
import FormRow from '@/components/ui/FormRow.vue'
import BetterVoicesNotice from '@/features/voice/components/BetterVoicesNotice.vue'
import VoiceField from '@/features/voice/components/VoiceField.vue'
import { useSpeakerVoices } from '@/features/voice/composables/useSpeakerVoices'
import { useVoiceChoice } from '@/features/voice/composables/useVoiceChoice'
import { useVoiceSample } from '@/features/voice/composables/useVoiceSample'
import { forgetVoiceChoice, ownVoiceChoice, readSpeechSpeed, saveSpeakerId } from '@/features/voice/lib/voice-storage'
import { LANGUAGE_NAME } from '@/features/voice/model/voice'
import type { ProjectId } from '@/model/branded'

const props = defineProps<{ projectId: ProjectId; disabled: boolean }>()

const { language, voices, voiceId, applicationVoice, failure: listFailure } = useSpeakerVoices(() => props.projectId)
const { isPlaying, failure: sampleFailure, play, stop } = useVoiceSample()
const choice = useVoiceChoice(shownChoice, saveChoice)

const basicVoices = computed(() => {
  const listed = voices.value ?? []
  return listed.every(({ quality }) => quality === 'basic') ? listed : []
})

function shownChoice(): string {
  const own = ownVoiceChoice(`speaker.${language.value}`, props.projectId)
  return voices.value?.find(({ id }) => id === own)?.id ?? 'default'
}

function saveChoice(chosen: string): boolean {
  if (chosen === 'default') return forgetVoiceChoice(`speaker.${language.value}`, props.projectId)
  return saveSpeakerId(language.value, chosen, props.projectId)
}

function toggleSample(): void {
  if (isPlaying.value) stop()
  else play({ language: language.value, voiceId: voiceId.value || undefined, speed: readSpeechSpeed(props.projectId) })
}

watch([() => props.disabled, language, voiceId, () => readSpeechSpeed(props.projectId)], stop)
</script>

<template>
  <FormRow
    label="Voice"
    label-for="project-speaker-voice"
    :hint="`${LANGUAGE_NAME[language]} voices of this Mac.`"
    :tag="choice === 'default' ? undefined : 'Set here'"
    :disabled="disabled"
    stacks-when-narrow
    data-testid="project-voice-speaker"
  >
    <VoiceField
      id="project-speaker-voice"
      v-model="choice"
      :default-label="`Default · ${applicationVoice?.name}`"
      :voices="voices"
      :is-playing="isPlaying"
      :failure="sampleFailure || listFailure"
      :disabled="disabled"
      @toggle-sample="toggleSample"
    />
  </FormRow>
  <BetterVoicesNotice v-if="basicVoices.length" :language="language" :voice-count="basicVoices.length" :dimmed="disabled" />
</template>
