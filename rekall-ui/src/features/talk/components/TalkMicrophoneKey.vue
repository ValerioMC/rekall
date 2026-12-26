<script setup lang="ts">
import { computed } from 'vue'
import TalkGlyph from '@/features/talk/components/TalkGlyph.vue'
import type { MicrophoneState } from '@/features/talk/composables/useTalkMicrophone'
import DictationLevel from '@/features/voice/components/DictationLevel.vue'
import type { VoiceLevel } from '@/features/voice/model/voice'

interface RunningKey {
  readonly label: string
  readonly level: VoiceLevel
}

const props = defineProps<{ microphone: MicrophoneState }>()

const emit = defineEmits<{ listen: []; mute: [] }>()

const RUNNING_KEYS: Readonly<Record<Exclude<MicrophoneState, 'none' | 'off'>, RunningKey>> = {
  starting: { label: 'Starting', level: 'starting' },
  downloading: { label: 'Starting', level: 'starting' },
  listening: { label: 'Listening', level: 'live' },
  finishing: { label: 'Finishing', level: 'settling' }
}

const running = computed(() => (props.microphone === 'none' || props.microphone === 'off' ? null : RUNNING_KEYS[props.microphone]))
</script>

<template>
  <button
    v-if="running"
    type="button"
    class="talk-live mic-key focus-ring inline-flex h-8 items-center gap-1.75 rounded-control px-2.5 whitespace-nowrap"
    aria-pressed="true"
    :disabled="microphone === 'finishing'"
    title="Stop listening"
    data-testid="talk-microphone"
    @click="emit('mute')"
  >
    <DictationLevel :level="running.level" />{{ running.label }}
  </button>
  <button
    v-else-if="microphone === 'off'"
    type="button"
    class="key-quiet mic-key focus-ring inline-flex h-8 items-center gap-1.75 rounded-control px-2.5 whitespace-nowrap"
    aria-pressed="false"
    data-testid="talk-microphone"
    @click="emit('listen')"
  >
    <TalkGlyph name="microphone" />Listen
  </button>
</template>

<style scoped>
.mic-key {
  min-width: 5.875rem;
}

.talk-live {
  color: var(--color-session-strong);
  background: color-mix(in srgb, var(--color-session) 14%, var(--color-surface));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-session) 45%, transparent);
}
</style>
