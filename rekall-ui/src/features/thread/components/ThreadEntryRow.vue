<script setup lang="ts">
import { computed, ref } from 'vue'
import ChatMessage from '@/features/chat/components/ChatMessage.vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import { entryTime } from '../lib/entry-time'
import { milestoneGlyph, milestoneHeadline, passNote } from '../lib/milestone-words'
import type { ActionsEntry, ApprovalEntry, MilestoneEntry, WordsEntry } from '../model/thread-entry'
import ThreadActionsFold from './ThreadActionsFold.vue'
import ThreadGlyph from './ThreadGlyph.vue'

/**
 * One line of the thread: a milestone from Rekall's records, words of the person or the model, an
 * approval, or a stretch of tool work in plain words. The calls show only inside its opened fold.
 */
const props = defineProps<{
  entry: MilestoneEntry | WordsEntry | ApprovalEntry | ActionsEntry
  first: boolean
  last: boolean
  arriving: boolean
  canOpenFullChat?: boolean
  /** The peek's row: closer together and the model's words held to a few lines. */
  compact?: boolean
}>()

defineEmits<{ 'open-full-chat': [opener: HTMLElement] }>()

const foldOpen = ref(false)

const TONE: Readonly<Record<string, string>> = {
  session: 'text-session',
  safe: 'text-safe',
  warn: 'text-warn',
  filed: 'text-filed',
  muted: 'text-text-muted'
}

const when = computed(() => entryTime(props.entry.at))
const milestone = computed(() => (props.entry.type === 'milestone' ? props.entry : null))
const words = computed(() => (props.entry.type === 'words' ? props.entry : null))
const approval = computed(() => (props.entry.type === 'approval' ? props.entry : null))
const actions = computed(() => (props.entry.type === 'actions' ? props.entry : null))
const glyph = computed(() => {
  if (milestone.value) return milestoneGlyph(milestone.value)
  if (words.value) return { name: 'user', tone: 'muted' as const }
  if (approval.value) return { name: 'shield', tone: approval.value.status === 'asked' ? ('session' as const) : ('warn' as const) }
  return { name: 'actions', tone: 'muted' as const }
})
</script>

<template>
  <li
    class="relative grid grid-cols-[28px_minmax(0,1fr)_auto] gap-x-2.5 focus-visible:outline-none"
    :class="[compact ? 'py-1.5' : 'py-2', arriving && 'thread-arrive', foldOpen ? 'max-w-none' : 'max-w-[720px]']"
    tabindex="-1"
    data-thread-entry
    :data-entry-type="entry.type"
    :data-testid="`thread-${entry.type}`"
  >
    <span
      class="absolute left-[13px] w-px bg-border"
      :class="[first ? 'top-3.5' : 'top-0', last ? 'bottom-[calc(100%-22px)]' : 'bottom-0']"
      aria-hidden="true"
    />
    <span class="relative z-1 grid h-[22px] w-7 place-items-center" :class="[compact ? 'bg-surface' : 'bg-canvas', TONE[glyph.tone]]">
      <SessionProviderMark v-if="words && words.speaker === 'model' && words.provider" :provider="words.provider" :size="16" />
      <ThreadGlyph v-else :name="glyph.name" />
    </span>

    <div class="min-w-0">
      <template v-if="milestone">
        <p class="flex min-h-[22px] flex-wrap items-baseline gap-x-2 text-body leading-[22px]">
          <b class="font-medium">{{ milestoneHeadline(milestone) }}</b>
          <span v-if="passNote(milestone)" class="text-text-muted">{{ passNote(milestone) }}</span>
          <span v-else-if="milestone.kind === 'deviation' && milestone.stepNumber" class="text-text-muted">step {{ milestone.stepNumber }}</span>
        </p>
        <p v-if="milestone.kind === 'decision'" class="max-w-[66ch] text-small text-text-muted">
          <span>{{ milestone.title }}</span>
          <span v-if="milestone.detail" class="ml-2 text-text">{{ milestone.detail }}</span>
        </p>
        <p v-else-if="milestone.kind === 'stepClaimed' && milestone.detail" class="max-w-[66ch] text-small text-text-muted">
          <code class="font-mono text-caption text-text">{{ milestone.detail }}</code>
        </p>
        <p v-else class="max-w-[66ch] text-small text-text-muted">{{ milestone.title }}</p>
      </template>

      <template v-else-if="words">
        <p class="min-h-[22px] text-caption leading-[22px] text-text-subtle">
          {{ words.speaker === 'person' ? 'You' : words.provider ? SESSION_PROVIDER_LABEL[words.provider] : 'Model' }}
        </p>
        <p
          v-if="words.speaker === 'person'"
          class="inline-block max-w-[62ch] rounded-control border border-border bg-surface-raised px-3 py-2 text-body leading-normal whitespace-pre-wrap break-words text-text"
        >
          {{ words.text }}
        </p>
        <ChatMessage v-else role="assistant" :text="words.text" :complete="words.complete" :class="compact && 'max-h-[7.5rem] overflow-hidden'" />
      </template>

      <template v-else-if="approval">
        <p class="flex min-h-[22px] flex-wrap items-baseline gap-x-2 text-body leading-[22px]">
          <b class="font-medium">{{ approval.status === 'asked' ? approval.request : 'You denied' }}</b>
          <code class="rounded-key border border-border bg-surface px-1.5 font-mono text-caption leading-[18px] text-text-muted">{{ approval.command }}</code>
        </p>
        <p class="text-small text-text-muted">{{ approval.status === 'asked' ? 'Waiting for your answer below.' : approval.request }}</p>
      </template>

      <ThreadActionsFold
        v-else-if="actions"
        :entry="actions"
        :can-open-full-chat="canOpenFullChat === true"
        @update:open="foldOpen = $event"
        @open-full-chat="$emit('open-full-chat', $event)"
      />
    </div>

    <time class="font-mono text-caption leading-[22px] tabular-nums text-text-subtle" :datetime="entry.at">{{ when }}</time>
  </li>
</template>
