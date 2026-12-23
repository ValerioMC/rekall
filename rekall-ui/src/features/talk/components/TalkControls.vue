<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import TalkGlyph from '@/features/talk/components/TalkGlyph.vue'
import type { MicrophoneState } from '@/features/talk/composables/useTalkMicrophone'
import { placeTitle } from '@/features/talk/lib/place-title'
import type { TalkPlace } from '@/features/talk/model/talk'
import DictationLevel from '@/features/voice/components/DictationLevel.vue'
import type { VoiceLevel } from '@/features/voice/model/voice'

/** The foot of the panel: what went wrong, the screen the next words are filed under, the field and the keys. */
const props = defineProps<{
  place: TalkPlace
  microphone: MicrophoneState
  microphoneProblem: string | null
  pointing: boolean
  canSend: boolean
  sending: boolean
  sendError: string | null
  sendShortcut: string
  ended: boolean
  restartRefusal: string | null
  restarting: boolean
}>()

const emit = defineEmits<{ add: []; send: []; listen: []; mute: []; point: []; restart: [] }>()

const typed = defineModel<string>({ required: true })

const MAX_ROWS = 4

const MICROPHONE_KEY: Readonly<Record<Exclude<MicrophoneState, 'none' | 'off'>, { readonly label: string; readonly level: VoiceLevel }>> = {
  starting: { label: 'Starting…', level: 'starting' },
  downloading: { label: 'Starting…', level: 'starting' },
  listening: { label: 'Listening', level: 'live' },
  finishing: { label: 'Finishing…', level: 'settling' }
}

const rows = computed(() => Math.min(MAX_ROWS, typed.value.split('\n').length))
const running = computed(() => (props.microphone === 'none' || props.microphone === 'off' ? null : MICROPHONE_KEY[props.microphone]))

function onEnter(event: KeyboardEvent): void {
  if (event.isComposing || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return
  event.preventDefault()
  emit('add')
}
</script>

<template>
  <footer class="grid shrink-0 gap-2 border-t border-border px-3.5 pt-2.5 pb-3" data-testid="talk-controls">
    <p v-if="ended" class="thread-arrive flex items-center gap-2.5 text-small text-text" role="status" data-testid="talk-ended">
      {{ restartRefusal ?? 'The session ended. Your words are kept.' }}
      <AppButton class="ml-auto shrink-0" variant="primary" :disabled="restartRefusal !== null" :loading="restarting" data-testid="talk-restart" @click="emit('restart')">Start again</AppButton>
    </p>
    <p v-else-if="sendError" class="thread-arrive flex items-start gap-2.5 text-small text-text" role="alert" data-testid="talk-send-error">
      <TalkGlyph name="problem" class="mt-0.5 text-danger" />
      <span class="min-w-0 wrap-anywhere">Not sent, and your words are kept. {{ sendError }}</span>
    </p>
    <p v-if="microphoneProblem" class="thread-arrive flex items-start gap-2.5 text-small text-text" role="alert" data-testid="talk-microphone-problem">
      <TalkGlyph name="problem" class="mt-0.5 text-danger" />
      <span class="min-w-0 wrap-anywhere">{{ microphoneProblem }}</span>
    </p>
    <p v-if="microphone === 'downloading'" class="thread-arrive text-small text-text" role="status">Downloading Apple’s speech model. This happens once.</p>

    <p class="flex items-baseline gap-1.25 text-caption whitespace-nowrap text-text-muted">
      Now on
      <span class="talk-now grid min-w-0" data-testid="talk-now">
        <Transition name="talk-now">
          <span :key="place.address" class="truncate font-medium text-text">{{ placeTitle(place) }}</span>
        </Transition>
      </span>
    </p>
    <textarea
      v-model="typed"
      class="field block min-h-8 w-full resize-none rounded-control px-2.5 py-1.25 leading-[1.4] text-text"
      :rows="rows"
      :placeholder="microphone === 'none' ? 'Type what you want to change here' : 'Speak, or type here'"
      :aria-label="microphone === 'none' ? 'Type what you want to change here' : 'Type instead of speaking'"
      data-testid="talk-field"
      @keydown.enter="onEnter"
    />
    <div class="flex items-center gap-2">
      <button
        v-if="running"
        type="button"
        class="talk-live focus-ring inline-flex h-8 items-center gap-1.75 rounded-control px-2.5 whitespace-nowrap"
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
        class="key-quiet focus-ring inline-flex h-8 items-center gap-1.75 rounded-control px-2.5 whitespace-nowrap"
        aria-pressed="false"
        data-testid="talk-microphone"
        @click="emit('listen')"
      >
        <TalkGlyph name="microphone" />Listen
      </button>
      <button
        type="button"
        class="focus-ring inline-flex h-8 items-center gap-1.75 rounded-control px-2.5 whitespace-nowrap"
        :class="pointing ? 'talk-pointing' : 'key-quiet'"
        :aria-pressed="pointing"
        title="Pick one thing on the screen you are on"
        data-testid="talk-point"
        @click="emit('point')"
      >
        <TalkGlyph name="pick" />{{ pointing ? 'Pointing' : 'Point' }}
      </button>
      <AppButton class="ml-auto" :variant="pointing ? 'secondary' : 'primary'" :disabled="!canSend" :loading="sending" data-testid="talk-send" @click="emit('send')">
        {{ sendError ? 'Send again' : 'Send' }} <kbd class="text-caption tracking-wider">{{ sendShortcut }}</kbd>
      </AppButton>
    </div>
  </footer>
</template>

<style scoped>
.talk-live {
  color: var(--color-session-strong);
  background: color-mix(in srgb, var(--color-session) 14%, var(--color-surface));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-session) 45%, transparent);
}

.talk-pointing {
  color: var(--color-accent-strong);
  background: var(--color-accent-soft);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-accent) 45%, transparent);
}

.talk-now > * {
  grid-area: 1 / 1;
}

.talk-now-enter-active {
  transition:
    opacity var(--motion-quick) var(--ease-enter),
    transform var(--motion-quick) var(--ease-enter);
}

.talk-now-leave-active {
  transition: opacity var(--motion-press) var(--ease-exit);
}

.talk-now-enter-from {
  opacity: 0;
  transform: translateY(0.25rem);
}

.talk-now-leave-to {
  opacity: 0;
}
</style>
