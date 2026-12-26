<script setup lang="ts">
import { nativeSpeech } from '@/features/voice/api/speech.api'
import { nativeVoice } from '@/features/voice/api/voice.api'
import ReadAloudPanel from '@/features/voice/components/ReadAloudPanel.vue'
import SendingPausePanel from '@/features/voice/components/SendingPausePanel.vue'
import SpokenLanguagePanel from '@/features/voice/components/SpokenLanguagePanel.vue'

const canDictate = nativeVoice() !== null
const canSpeak = nativeSpeech() !== null
</script>

<template>
  <SpokenLanguagePanel :can-dictate="canDictate" />
  <SendingPausePanel v-if="canDictate" />
  <ReadAloudPanel v-if="canSpeak" />
</template>
