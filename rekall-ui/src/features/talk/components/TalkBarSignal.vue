<script setup lang="ts">
import { computed } from 'vue'
import TalkGlyph from '@/features/talk/components/TalkGlyph.vue'
import TalkSpeaker from '@/features/talk/components/TalkSpeaker.vue'
import { keepsListening, type MicrophoneState } from '@/features/talk/composables/useTalkMicrophone'
import { fillTiming, type PauseFill } from '@/features/talk/lib/pause-fill'
import type { TurnPhase } from '@/features/talk/lib/turn'
import ThreadLiveDot from '@/features/thread/components/ThreadLiveDot.vue'
import DictationLevel from '@/features/voice/components/DictationLevel.vue'

const props = defineProps<{ microphone: MicrophoneState; phase: TurnPhase | null; fill: PauseFill | null; working: boolean; reading: boolean }>()

const showsWork = computed(() => props.working && props.phase !== null && props.phase !== 'speaking')
const timing = computed(() => props.fill && fillTiming(props.fill, Date.now()))
</script>

<template>
  <span class="grid size-3.5 shrink-0 place-items-center" data-testid="talk-bar-signal">
    <TalkSpeaker v-if="reading" state="speaking" class="size-3.5 text-session-strong" data-testid="talk-bar-speaker" />
    <svg v-else-if="fill && timing" :key="fill.startedAt" class="size-3.5" viewBox="0 0 14 14" fill="none" stroke-width="2" aria-hidden="true" data-testid="talk-bar-ring">
      <circle class="stroke-border-strong" cx="7" cy="7" r="5.5" />
      <circle class="ring-fill stroke-accent" cx="7" cy="7" r="5.5" pathLength="100" :style="timing" />
    </svg>
    <ThreadLiveDot v-else-if="showsWork" />
    <DictationLevel v-else-if="keepsListening(microphone)" :level="microphone === 'resting' ? 'resting' : 'live'" />
    <TalkGlyph v-else name="talk" class="!size-3.5 text-text-subtle" />
  </span>
</template>

<style scoped>
.ring-fill {
  stroke-dasharray: 100;
  transform: rotate(-90deg);
  transform-origin: 50% 50%;
  animation: ring-fill linear both;
}

@keyframes ring-fill {
  from {
    stroke-dashoffset: 100;
  }

  to {
    stroke-dashoffset: 0;
  }
}
</style>
