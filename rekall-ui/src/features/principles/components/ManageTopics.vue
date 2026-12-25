<script setup lang="ts">
import { computed, ref } from 'vue'
import TopicDeleteDialog from './TopicDeleteDialog.vue'
import TopicDialog from './TopicDialog.vue'
import AppButton from '@/components/ui/AppButton.vue'
import { canMove, movedOne, movedTo, type Direction } from '@/common/list-order'
import { useAsyncAction } from '@/composables/useAsyncAction'
import type { PrincipleTopic } from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import type { PrincipleTopicId } from '@/model/branded'

const LAST_TOPIC = 'The last topic cannot be deleted: every principle needs one.'

const props = defineProps<{ topics: readonly PrincipleTopic[]; counts: Readonly<Record<string, number>> }>()

const store = usePrincipleLibraryStore()
const { run, isRunning } = useAsyncAction()
const form = ref<{ readonly existing: PrincipleTopic | null } | null>(null)
const deleting = ref<PrincipleTopic | null>(null)
const dragged = ref<PrincipleTopicId | null>(null)
const over = ref<PrincipleTopicId | null>(null)

const ids = computed(() => props.topics.map((topic) => topic.id))
const others = computed(() => props.topics.filter((topic) => topic.id !== deleting.value?.id))

async function reorder(next: readonly PrincipleTopicId[]): Promise<void> {
  if (isRunning.value || next.every((id, index) => id === ids.value[index])) return
  await run(() => store.reorderTopics(next))
}

function step(id: PrincipleTopicId, direction: Direction): void {
  void reorder(movedOne(ids.value, id, direction))
}

function settle(): void {
  dragged.value = null
  over.value = null
}

function hover(event: DragEvent, id: PrincipleTopicId): void {
  if (!dragged.value || dragged.value === id) return
  event.preventDefault()
  over.value = id
}

function drop(id: PrincipleTopicId): void {
  if (dragged.value) void reorder(movedTo(ids.value, dragged.value, id))
  settle()
}

function lift(event: DragEvent, id: PrincipleTopicId): void {
  event.dataTransfer?.setData('text/plain', id)
  dragged.value = id
}
</script>

<template>
  <section class="overflow-hidden rounded-card border border-border bg-surface" aria-label="Topics">
    <header class="flex items-start justify-between gap-2.5 border-b border-border-strong px-5 py-4">
      <div>
        <h3 class="text-title font-semibold text-text">Topics</h3>
        <p class="mt-1 text-caption text-text-subtle">These are the rows of every map, top to bottom.</p>
      </div>
      <AppButton size="sm" data-testid="manage-new-topic" @click="form = { existing: null }"><svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        New topic</AppButton>
    </header>
    <TransitionGroup tag="ol" name="step-list">
      <li
        v-for="(topic, index) in topics"
        :key="topic.id"
        class="topic"
        :class="{ lifted: dragged === topic.id, over: over === topic.id }"
        draggable="true"
        :data-testid="`manage-topic-${topic.id}`"
        @dragstart="lift($event, topic.id)"
        @dragover="hover($event, topic.id)"
        @drop.prevent="drop(topic.id)"
        @dragend="settle"
      >
        <span class="cursor-grab text-text-subtle" title="Drag to reorder" aria-hidden="true">⠿</span>
        <span class="grid h-5 w-6 place-items-center rounded-key border border-border-strong text-micro tabular-nums">{{ index + 1 }}</span>
        <span class="min-w-0">
          <strong class="block font-semibold text-text">{{ topic.name }}</strong>
          <span v-if="topic.hint" class="block text-caption text-text-subtle">{{ topic.hint }}</span>
        </span>
        <span class="text-caption tabular-nums text-text-subtle" title="Principles of the library filed here">{{ counts[topic.id] ?? 0 }}</span>
        <span class="flex gap-0.5">
          <AppButton size="icon" variant="ghost" :disabled="!canMove(ids, topic.id, 'up')" :aria-label="`Move ${topic.name} up`" title="Move up" data-testid="topic-up" @click="step(topic.id, 'up')">
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
          </AppButton>
          <AppButton size="icon" variant="ghost" :disabled="!canMove(ids, topic.id, 'down')" :aria-label="`Move ${topic.name} down`" title="Move down" data-testid="topic-down" @click="step(topic.id, 'down')">
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
          </AppButton>
          <AppButton size="icon" variant="ghost" :aria-label="`Rename ${topic.name}`" title="Rename and change the hint" data-testid="topic-edit" @click="form = { existing: topic }">
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3" /></svg>
          </AppButton>
          <AppButton size="icon" variant="danger-quiet" :disabled="topics.length === 1" :aria-label="`Delete ${topic.name}`" :title="topics.length === 1 ? LAST_TOPIC : 'Delete'" data-testid="topic-delete" @click="deleting = topic">
            <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>
          </AppButton>
        </span>
      </li>
    </TransitionGroup>
    <p v-if="topics.length === 1" class="border-t border-dashed border-border-strong px-3.5 py-2 text-caption text-text-muted" data-testid="last-topic-reason">
      {{ LAST_TOPIC }}
    </p>

    <Teleport to="body">
      <Transition name="dialog">
        <TopicDialog v-if="form" :existing="form.existing" @cancel="form = null" @saved="form = null" />
      </Transition>
    </Teleport>
    <Teleport to="body">
      <Transition name="dialog">
        <TopicDeleteDialog v-if="deleting" :topic="deleting" :others="others" :count="counts[deleting.id] ?? 0" @close="deleting = null" />
      </Transition>
    </Teleport>
  </section>
</template>

<style scoped>
.topic {
  display: grid;
  grid-template-columns: 20px 24px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 10px;
  min-height: 52px;
  padding: 7px 14px 7px 10px;
  border-top: 1px solid var(--color-border);
  background: var(--color-surface);
}

.topic:hover {
  background: var(--color-surface-raised);
}

.lifted {
  background: var(--color-surface-hover);
  box-shadow: var(--shadow-lift);
}

.over {
  box-shadow: inset 0 2px 0 var(--color-accent);
}

@container principles (width < 39rem) {
  .topic {
    grid-template-columns: 20px 24px minmax(0, 1fr) auto;
  }

  .topic > :last-child {
    grid-column: 1 / -1;
    justify-content: flex-end;
  }
}
</style>
