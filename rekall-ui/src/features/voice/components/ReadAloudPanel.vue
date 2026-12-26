<script setup lang="ts">
import { computed, watch } from 'vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import FormRow from '@/components/ui/FormRow.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'
import BetterVoicesNotice from '@/features/voice/components/BetterVoicesNotice.vue'
import VoiceField from '@/features/voice/components/VoiceField.vue'
import { useSpeakerVoices } from '@/features/voice/composables/useSpeakerVoices'
import { useVoiceChoice } from '@/features/voice/composables/useVoiceChoice'
import { useVoiceSample } from '@/features/voice/composables/useVoiceSample'
import { isReadAloudOn, readSpeechSpeed, saveReadAloud, saveSpeechSpeed } from '@/features/voice/lib/voice-storage'
import { SPEECH_SPEEDS } from '@/features/voice/model/speech'
import { useDictationStore } from '@/features/voice/store/dictation.store'

const dictation = useDictationStore()
const readAloud = useVoiceChoice(isReadAloudOn, saveReadAloud)
const speed = useVoiceChoice(readSpeechSpeed, saveSpeechSpeed)
const { language, voices, voiceId, failure: listFailure } = useSpeakerVoices()
const { isPlaying, failure: sampleFailure, play, stop } = useVoiceSample()

const basicVoices = computed(() => {
  const listed = voices.value ?? []
  return listed.every(({ quality }) => quality === 'basic') ? listed : []
})

function toggleSample(): void {
  if (isPlaying.value) stop()
  else void play({ language: language.value, voiceId: voiceId.value || undefined, speed: speed.value })
}

watch([readAloud, voiceId, speed, () => dictation.language], stop)
</script>

<template>
  <FormPanel title="When the answer arrives" aria-label="When the answer arrives" class="@container" data-testid="read-aloud-panel">
    <FormRow
      label="Read the answer aloud"
      hint="The voice starts at the first sentence. Code, tables and links stay on the screen."
    >
      <AppSwitch v-model="readAloud" label="Read the answer aloud" />
    </FormRow>
    <FormRow
      label="Voice"
      label-for="speaker-voice"
      hint="One of this Mac’s own voices: free, offline, nothing leaves the machine."
      :disabled="!readAloud"
      stacks-when-narrow
    >
      <VoiceField
        id="speaker-voice"
        v-model="voiceId"
        :voices="voices"
        :is-playing="isPlaying"
        :failure="sampleFailure || listFailure"
        :disabled="!readAloud"
        @toggle-sample="toggleSample"
      />
    </FormRow>
    <BetterVoicesNotice v-if="basicVoices.length" :language="language" :voice-count="basicVoices.length" :dimmed="!readAloud" />
    <FormRow label="Speed" hint="How fast the voice reads." :disabled="!readAloud" stacks-when-narrow>
      <SegmentedControl v-model="speed" class="tabular-nums" :options="SPEECH_SPEEDS" label="Speed" :disabled="!readAloud" />
    </FormRow>
  </FormPanel>
</template>
