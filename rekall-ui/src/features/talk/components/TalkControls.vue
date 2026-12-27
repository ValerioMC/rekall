<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import TalkGlyph from '@/features/talk/components/TalkGlyph.vue'
import TalkLine from '@/features/talk/components/TalkLine.vue'
import TalkMicrophoneKey from '@/features/talk/components/TalkMicrophoneKey.vue'
import TalkProblem from '@/features/talk/components/TalkProblem.vue'
import TalkTurnKey from '@/features/talk/components/TalkTurnKey.vue'
import type { MicrophoneState } from '@/features/talk/composables/useTalkMicrophone'
import type { PauseFill } from '@/features/talk/lib/pause-fill'
import type { TurnPhase } from '@/features/talk/lib/turn'
import type { TalkPlace } from '@/features/talk/model/talk'
import type { ProjectId } from '@/model/branded'

/** The foot of the panel: what went wrong, the screen the next words are filed under, the field and the keys. */
defineProps<{
  projectId: ProjectId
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
  phase: TurnPhase | null
  fill: PauseFill | null
  reading: boolean
  readingProblem: string | null
  asksApproval: boolean
}>()

const emit = defineEmits<{ add: []; turn: []; wait: []; listen: []; mute: []; point: []; restart: [] }>()

const typed = defineModel<string>({ required: true })

const MAX_ROWS = 4

const rows = computed(() => Math.min(MAX_ROWS, typed.value.split('\n').length))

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
    <TalkProblem v-else-if="sendError" data-testid="talk-send-error">Not sent, and your words are kept. {{ sendError }}</TalkProblem>
    <TalkProblem v-if="microphoneProblem" data-testid="talk-microphone-problem">{{ microphoneProblem }}</TalkProblem>
    <TalkProblem v-if="readingProblem" data-testid="talk-reading-problem">Not read aloud. {{ readingProblem }}</TalkProblem>
    <p v-if="microphone === 'downloading'" class="thread-arrive text-small text-text" role="status">Downloading Apple’s speech model. This happens once.</p>

    <TalkLine :project-id="projectId" :place="place" :phase="phase" :reading="reading" :asks-approval="asksApproval" :ended="ended" @wait="emit('wait')" />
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
      <TalkMicrophoneKey :microphone="microphone" @listen="emit('listen')" @mute="emit('mute')" />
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
      <TalkTurnKey
        :phase="phase"
        :fill="fill"
        :reading="reading"
        :can-send="canSend"
        :sending="sending"
        :failed="sendError !== null"
        :pointing="pointing"
        :shortcut="sendShortcut"
        @press="emit('turn')"
      />
    </div>
  </footer>
</template>

<style scoped>
.talk-pointing {
  color: var(--color-accent-strong);
  background: var(--color-accent-soft);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-accent) 45%, transparent);
}
</style>
