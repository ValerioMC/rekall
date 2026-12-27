<script setup lang="ts">
import { computed } from 'vue'
import type { TalkHeading } from '@/features/talk/composables/useTalkHeading'
import { nativeSpeech } from '@/features/voice/api/speech.api'
import { nativeVoice } from '@/features/voice/api/voice.api'
import { talkSettingsPathOf } from '@/features/voice/lib/voice-source'
import { isAutoSendOn, isReadAloudOn, readSendingPause } from '@/features/voice/lib/voice-storage'
import type { ProjectId } from '@/model/branded'

/** What a talk is for, until the first message is sent. */
const props = defineProps<{ heading: TalkHeading; projectId: ProjectId }>()

const canDictate = nativeVoice() !== null
const taskExample = computed(() => `${props.heading.project?.taskKey ?? 'RK'}-12`)
const canSpeak = nativeSpeech() !== null
const promises = computed(() => [
  ...(canDictate && isAutoSendOn(props.projectId) ? [`Stop for ${readSendingPause(props.projectId)} s and they are sent.`] : []),
  ...(canSpeak && isReadAloudOn(props.projectId) ? ['The answer is read to you.'] : [])
])
const offersHandsFree = computed(() => canDictate && !isAutoSendOn(props.projectId) && !isReadAloudOn(props.projectId))
const setupPath = computed(() => talkSettingsPathOf(['autoSend', 'readAloud'], props.projectId))
</script>

<template>
  <div data-testid="talk-intro">
    <template v-if="heading.kind === 'task'">
      <p class="text-text">Walk around Rekall and say what you want to change.</p>
      <p class="mt-1.5 text-small text-text-muted">Your words are filed under the screen you are on. Press Point to pick one thing on it.</p>
    </template>
    <template v-else>
      <p class="text-text">Walk around the pages and say what you want to change.</p>
      <p class="mt-1.5 text-small text-text-muted">
        Your words are filed under the page you are on. Name a task, such as {{ taskExample }}, and the session reads it whole before it answers.
      </p>
    </template>
    <p v-if="promises.length > 0" class="mt-1.5 text-small text-text-muted" data-testid="talk-intro-turn">{{ promises.join(' ') }}</p>
    <p v-else-if="offersHandsFree" class="mt-1.5 text-small text-text-muted" data-testid="talk-intro-turn">
      Rekall can also send by itself when you stop, and read the answers to you.
      <RouterLink class="focus-ring rounded-key text-text underline decoration-border-strong underline-offset-2" :to="setupPath" data-testid="talk-intro-setup">Set it up</RouterLink>
    </p>
  </div>
</template>
