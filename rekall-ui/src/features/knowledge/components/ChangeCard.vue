<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ChangeDetailView from '@/features/knowledge/components/ChangeDetailView.vue'
import DiscussKey from '@/features/knowledge/components/DiscussKey.vue'
import KnowledgeGlyph from '@/features/knowledge/components/KnowledgeGlyph.vue'
import TaskCodeChip from '@/features/knowledge/components/TaskCodeChip.vue'
import { relativeTime } from '@/common/format/relative-time'
import { detailOf, type CurrentKnowledge } from '@/features/knowledge/lib/change-detail'
import { holdOf, verbOf } from '@/features/knowledge/lib/change-words'
import type { PendingChange } from '@/features/knowledge/model/change'
import type { KnowledgeChangeId } from '@/model/branded'

/**
 * One waiting change: its subject and reason in a row, and, opened, its before and after beside the
 * decisions. `discussion` is given only where the change can be talked over.
 */
const props = defineProps<{
  change: PendingChange
  open: boolean
  current: CurrentKnowledge
  busy: boolean
  discussion: { readonly live: boolean; readonly refusal: string | null; readonly launching: boolean } | null
}>()

const emit = defineEmits<{ open: []; accept: []; reject: []; show: [id: KnowledgeChangeId]; discuss: [] }>()

const hold = computed(() => holdOf(props.change))
const detail = computed(() => (props.open ? detailOf(props.change, props.current) : null))
const acceptVariant = computed(() => {
  if (hold.value || props.discussion?.live) return 'secondary'
  return props.open ? 'primary' : 'ghost'
})

const card = ref<HTMLElement | null>(null)

/** A change opened from elsewhere, such as a page's notice, may sit below the fold. */
async function bringIntoView(open: boolean): Promise<void> {
  if (!open) return
  await nextTick()
  if (props.open) card.value?.scrollIntoView?.({ block: 'nearest' })
}

watch(() => props.open, bringIntoView, { immediate: true })
</script>

<template>
  <article
    ref="card"
    class="rounded-card border transition-colors duration-(--motion-quick)"
    :class="open ? 'border-border-strong bg-surface-raised shadow-[var(--shadow-raised)]' : 'border-border bg-surface'"
    :data-testid="`change-${change.id}`"
  >
    <div class="grid grid-cols-1 items-start gap-x-3.5 gap-y-2 px-4 py-3 @[760px]:grid-cols-[136px_minmax(0,1fr)_auto]">
      <span class="inline-flex items-center gap-1.5 pt-0.5 text-small text-text-muted" data-testid="change-verb">
        <KnowledgeGlyph :shape="change.subject" class="size-3.5" />
        {{ verbOf(change) }}
      </span>
      <div class="min-w-0">
        <h3>
          <button
            type="button"
            class="focus-ring block max-w-full cursor-pointer truncate rounded-key text-left text-title font-semibold text-text"
            :aria-expanded="open"
            data-testid="change-title"
            @click="emit('open')"
          >
            {{ change.title }}
          </button>
        </h3>
        <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-text-muted">
          <span v-if="change.stale" class="rounded-full bg-warn-soft px-2 py-0.5 text-caption font-semibold text-warn" data-testid="change-stale">Out of date</span>
          <span v-if="change.blocker?.kind === 'PAGE_WAITING'" class="rounded-full bg-surface-hover px-2 py-0.5 text-caption font-semibold text-text-muted">
            Needs page {{ change.blocker.page }} first
          </span>
          <TaskCodeChip v-for="code in change.sourceTaskCodes" :key="code" :code="code" />
          <span class="text-text-subtle">{{ relativeTime(change.updatedAt) }}</span>
        </div>
        <p v-if="!open" class="mt-1 truncate text-small text-text-muted">{{ change.reason }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <DiscussKey v-if="discussion" :open="discussion.live" :busy="discussion.launching" :refusal="discussion.refusal" @press="emit('discuss')" />
        <AppButton :variant="open ? 'secondary' : 'ghost'" :disabled="busy" data-testid="change-reject" @click="emit('reject')">Reject</AppButton>
        <AppButton :variant="acceptVariant" :disabled="busy || hold !== null" data-testid="change-accept" @click="emit('accept')">Accept</AppButton>
      </div>
    </div>

    <Transition name="disclosure" @leave="(_element, done) => done()">
      <div v-if="detail" class="flex flex-col gap-3 px-4 pb-4 @[920px]:pl-[166px]">
        <p class="max-w-[75ch] text-body text-text">{{ change.reason }}</p>
        <p v-if="hold" class="flex flex-wrap items-center gap-2 text-small text-warn" data-testid="change-hold">
          <span>{{ hold.text }}</span>
          <button
            v-if="hold.first"
            type="button"
            class="focus-ring cursor-pointer rounded-key text-text underline underline-offset-3"
            data-testid="change-show-first"
            @click="emit('show', hold.first.changeId)"
          >
            Show new page {{ hold.first.page }}
          </button>
        </p>
        <ChangeDetailView :detail="detail" />
      </div>
    </Transition>
  </article>
</template>
