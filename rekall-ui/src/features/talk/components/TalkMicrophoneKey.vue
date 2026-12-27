<script setup lang="ts">
import { computed } from 'vue'
import TalkGlyph from '@/features/talk/components/TalkGlyph.vue'
import type { MicrophoneState } from '@/features/talk/composables/useTalkMicrophone'
import DictationLevel from '@/features/voice/components/DictationLevel.vue'
import { LANGUAGE_CODE, type VoiceLevel } from '@/features/voice/model/voice'
import { useDictationStore } from '@/features/voice/store/dictation.store'

interface RunningKey {
  readonly label: string
  readonly level: VoiceLevel | null
  readonly hint: string
}

const props = defineProps<{ microphone: MicrophoneState }>()

const emit = defineEmits<{ listen: []; mute: [] }>()

const dictation = useDictationStore()
const languageCode = computed(() => (dictation.runLanguage ? LANGUAGE_CODE[dictation.runLanguage] : null))

const STOP = 'Stop listening'

const RUNNING_KEYS: Readonly<Record<Exclude<MicrophoneState, 'none' | 'off'>, RunningKey>> = {
  starting: { label: 'Starting', level: 'starting', hint: STOP },
  downloading: { label: 'Starting', level: 'starting', hint: STOP },
  listening: { label: 'Listening', level: 'live', hint: STOP },
  resting: { label: 'Paused', level: null, hint: 'The microphone waits for the voice to finish. Click to turn it off' },
  finishing: { label: 'Finishing', level: 'settling', hint: STOP }
}

const running = computed(() => (props.microphone === 'none' || props.microphone === 'off' ? null : RUNNING_KEYS[props.microphone]))
</script>

<template>
  <button
    v-if="running"
    type="button"
    class="mic-key focus-ring inline-flex h-8 items-center gap-1.75 rounded-control px-2.5 whitespace-nowrap"
    :class="running.level ? 'talk-live' : 'talk-rests'"
    aria-pressed="true"
    :disabled="microphone === 'finishing'"
    :title="running.hint"
    data-testid="talk-microphone"
    @click="emit('mute')"
  >
    <DictationLevel v-if="running.level" :level="running.level" />
    <TalkGlyph v-else name="microphone" />{{ running.label }}
    <span v-if="languageCode" class="mic-code" data-testid="talk-language">{{ languageCode }}</span>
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

.mic-code {
  padding: 0.1875rem 0.3125rem;
  border-radius: var(--radius-key);
  color: var(--color-text);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-session) 55%, transparent);
  font-size: var(--text-caption);
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0.04em;
}

.talk-live {
  color: var(--color-session-strong);
  background: color-mix(in srgb, var(--color-session) 14%, var(--color-surface));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-session) 45%, transparent);
}

.talk-rests {
  color: var(--color-text-muted);
  background: var(--color-surface);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-session) 30%, transparent);
}
</style>
