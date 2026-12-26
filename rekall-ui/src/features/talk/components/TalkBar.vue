<script setup lang="ts">
import { computed, ref } from 'vue'
import TalkBarSignal from '@/features/talk/components/TalkBarSignal.vue'
import TalkGlyph from '@/features/talk/components/TalkGlyph.vue'
import type { TalkHeading } from '@/features/talk/composables/useTalkHeading'
import type { MicrophoneState } from '@/features/talk/composables/useTalkMicrophone'
import type { PauseFill } from '@/features/talk/lib/pause-fill'
import type { TurnPhase } from '@/features/talk/lib/turn'

/** The folded talk, at the right end of the dock's row: still listening, and marked when something waits to be read. */
const props = defineProps<{
  heading: TalkHeading
  microphone: MicrophoneState
  phase: TurnPhase | null
  fill: PauseFill | null
  working: boolean
  reading: boolean
  notSent: boolean
  unread: number
  asksApproval: boolean
}>()

const emit = defineEmits<{ unfold: [fromKeyboard: boolean] }>()

const key = ref<HTMLButtonElement | null>(null)
const name = computed(() => (props.heading.kind === 'task' ? props.heading.owner : props.heading.title))
const hint = computed(() => (props.heading.kind === 'task' ? 'Open the talk' : `Open the talk about ${props.heading.about}`))
const news = computed(() => {
  if (props.asksApproval) return 'Asks approval'
  if (props.notSent) return 'Not sent'
  if (props.unread === 0) return null
  return props.unread === 1 ? '1 answer' : `${props.unread} answers`
})

defineExpose({ focus: () => key.value?.focus() })
</script>

<template>
  <button
    ref="key"
    type="button"
    class="focus-ring pointer-events-auto absolute right-4 bottom-1.5 flex h-row items-center gap-2.5 rounded-full border border-border-strong bg-surface pr-2.5 pl-3.5 font-medium text-text shadow-lift hover:bg-surface-hover"
    :title="hint"
    data-testid="talk-bar"
    @click="emit('unfold', $event.detail === 0)"
  >
    <TalkBarSignal :microphone="microphone" :phase="phase" :fill="fill" :working="working" :reading="reading" />
    <span>Talk <span class="text-caption text-text-subtle" :class="heading.kind === 'task' ? 'font-mono' : 'font-normal'">{{ name }}</span></span>
    <span role="status">
      <span v-if="news" class="inline-flex h-5.5 items-center rounded-full bg-session px-2 text-caption font-semibold text-session-ink" data-testid="talk-bar-news">{{ news }}</span>
    </span>
    <TalkGlyph name="unfold" class="!size-3 text-text-subtle" />
  </button>
</template>
