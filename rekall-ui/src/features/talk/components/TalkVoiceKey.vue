<script setup lang="ts">
import { computed } from 'vue'
import TalkSpeaker from '@/features/talk/components/TalkSpeaker.vue'
import { nativeSpeech } from '@/features/voice/api/speech.api'
import { isReadAloudOn, saveReadAloud } from '@/features/voice/lib/voice-storage'
import { useToastStore } from '@/stores/toast.store'

const toasts = useToastStore()
const canSpeak = nativeSpeech() !== null
const isOn = computed(() => isReadAloudOn())
const label = computed(() => (isOn.value ? 'Answers are read aloud. Click to silence them' : 'Answers are not read aloud. Click to hear them'))

function toggle(): void {
  if (!saveReadAloud(!isOn.value)) toasts.notifyError('Could not save your choice')
}
</script>

<template>
  <button v-if="canSpeak" type="button" class="focus-ring" :title="label" :aria-label="label" :aria-pressed="isOn" data-testid="talk-voice" @click="toggle">
    <TalkSpeaker :state="isOn ? 'on' : 'off'" class="size-4" />
  </button>
</template>
