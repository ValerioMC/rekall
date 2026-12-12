<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import ChatTimelineRows from '@/features/chat/components/ChatTimelineRows.vue'
import { groupByParent } from '@/features/chat/lib/group-by-parent'
import type { ActionsEntry } from '../model/thread-entry'

/**
 * A stretch of tool work as one line in plain words. It opens to the calls and their diffs, and ends
 * with the way to the session's whole chat. It opens with the entry's arrival after a click, and at once from the keyboard.
 */
const props = defineProps<{ entry: ActionsEntry; canOpenFullChat: boolean }>()

const emit = defineEmits<{ 'open-full-chat': [opener: HTMLElement] }>()

const open = ref(false)
const arrives = ref(false)
const bodyId = `actions-${props.entry.key}`

const grouped = computed(() => groupByParent(props.entry.items))
const noun = computed(() => (props.entry.count === 1 ? 'action' : 'actions'))

function openFullChat(event: MouseEvent): void {
  emit('open-full-chat', event.currentTarget as HTMLElement)
}

function toggle(event: MouseEvent): void {
  open.value = !open.value
  arrives.value = event.detail > 0
}
</script>

<template>
  <div data-testid="thread-actions">
    <button
      type="button"
      class="focus-ring -ml-1.5 inline-flex min-h-7 cursor-pointer flex-wrap items-center gap-x-2 rounded-control pr-2.5 pl-1.5 text-left text-small text-text-muted transition-colors duration-(--motion-quick) hover:bg-surface hover:text-text"
      :aria-expanded="open"
      :aria-controls="bodyId"
      data-testid="thread-actions-toggle"
      @click="toggle"
    >
      <svg
        class="size-3.5 shrink-0 transition-transform duration-(--motion-quick)"
        :class="open && 'rotate-180'"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
      >
        <path d="m4 6.5 4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <b class="font-medium text-text">{{ entry.count }} {{ noun }}</b>
      <span>{{ entry.summary }}</span>
    </button>

    <div v-if="open" :id="bodyId" class="mt-1.5 overflow-hidden rounded-card border border-border bg-surface" :class="arrives && 'thread-arrive'" data-testid="thread-actions-body">
      <ol class="flex flex-col gap-2 p-2" aria-label="Actions in this stretch">
        <ChatTimelineRows :items="grouped.top" :inner="grouped.inner" :following-next="false" command-fallback="Shell command" />
      </ol>
      <div class="flex flex-wrap items-center justify-between gap-x-3 border-t border-border py-1.5 pr-2 pl-3 text-small text-text-muted">
        <span>{{ entry.count }} {{ noun }} in this stretch</span>
        <AppButton v-if="canOpenFullChat" variant="quiet" size="sm" data-testid="thread-open-full-chat" @click="openFullChat">
          Open this session's full chat <span aria-hidden="true">&rarr;</span>
        </AppButton>
      </div>
    </div>
  </div>
</template>
