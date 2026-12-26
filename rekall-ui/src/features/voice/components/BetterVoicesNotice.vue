<script setup lang="ts">
import AppButton from '@/components/ui/AppButton.vue'
import { useSettingFeedback } from '@/composables/useSettingFeedback'
import { nativeSpeech } from '@/features/voice/api/speech.api'
import type { VoiceLanguage } from '@/features/voice/model/voice'

const LANGUAGE_NAME: Readonly<Record<VoiceLanguage, string>> = { 'it-IT': 'Italian', 'en-US': 'English' }

defineProps<{ language: VoiceLanguage; voiceCount: number; dimmed: boolean }>()

const { announceFailure } = useSettingFeedback()

async function openVoiceSettings(): Promise<void> {
  try {
    await nativeSpeech()?.openVoiceSettings()
  } catch {
    announceFailure('Could not open macOS settings')
  }
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-border bg-canvas px-5 py-3.5" data-testid="better-voices">
    <p class="max-w-[70ch] flex-[1_1_26rem] text-small leading-[1.6]" :class="dimmed ? 'text-text-subtle' : 'text-text-muted'">
      <strong class="font-medium text-text">This Mac only has its basic {{ LANGUAGE_NAME[language] }} {{ voiceCount === 1 ? 'voice' : 'voices' }}.</strong>
      macOS has clearer ones to download for free: Accessibility, then Read &amp; Speak, then System voice. A downloaded voice
      appears here by itself.
    </p>
    <AppButton size="sm" class="ml-auto" data-testid="open-voice-settings" @click="openVoiceSettings">Open macOS settings</AppButton>
  </div>
</template>
