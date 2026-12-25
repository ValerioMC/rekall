<script setup lang="ts">
import { ref } from 'vue'
import { useAnchoredMenu } from '@/composables/useAnchoredMenu'
import type { PlaceGroup } from '@/features/principles/lib/places'
import type { PrincipleTopic } from '@/features/principles/model/principles'
import type { PrincipleSetId, PrincipleTopicId } from '@/model/branded'

export interface MoveTarget {
  readonly setId?: PrincipleSetId
  readonly topicId?: PrincipleTopicId
}

const MENU_WIDTH = 330

const props = defineProps<{
  places: readonly PlaceGroup[]
  topics: readonly PrincipleTopic[]
  setId: string
  topicId: PrincipleTopicId
  label: string
  triggerClass?: string
}>()

const emit = defineEmits<{ move: [target: MoveTarget] }>()

const trigger = ref<HTMLButtonElement | null>(null)
const { open, menu, placement, toggle, close, handleKeydown } = useAnchoredMenu(() => trigger.value, MENU_WIDTH)

function choose(target: MoveTarget): void {
  close(true)
  if (target.setId === props.setId || target.topicId === props.topicId) return
  emit('move', target)
}
</script>

<template>
  <button
    ref="trigger"
    type="button"
    class="focus-ring cursor-pointer"
    :class="triggerClass"
    aria-haspopup="menu"
    :aria-expanded="open"
    :aria-label="label"
    :title="label"
    data-testid="move-menu-trigger"
    @click.stop="toggle()"
  >
    <slot />
  </button>

  <Teleport to="body">
    <Transition name="popover" @before-leave="(element) => element.setAttribute('inert', '')">
      <div
        v-if="open"
        ref="menu"
        role="menu"
        :aria-label="label"
        class="fixed z-(--z-popover) overflow-y-auto rounded-card border border-border-strong bg-surface-raised p-1.5 shadow-lift"
        :style="placement"
        data-anchored-menu
        data-testid="move-menu"
        @keydown="handleKeydown"
      >
        <div class="grid grid-cols-2 gap-1">
          <div>
            <p class="px-2 pb-0.5 pt-1.5 text-caption font-semibold text-text-subtle">Move to a place</p>
            <template v-for="group in places" :key="group.id">
              <button
                v-for="column in group.columns"
                :key="column.id"
                type="button"
                role="menuitem"
                tabindex="-1"
                class="focus-ring flex w-full cursor-pointer justify-between gap-2 rounded-control py-1 pr-2 text-left text-small hover:bg-surface-hover"
                :class="[column.kind === 'framework' ? 'pl-5' : 'pl-2', column.id === setId ? 'text-text-subtle' : 'text-text']"
                :aria-current="column.id === setId ? 'true' : undefined"
                :aria-disabled="column.id === setId ? 'true' : undefined"
                :data-testid="`move-to-set-${column.id}`"
                @click="choose({ setId: column.id as PrincipleSetId })"
              >
                <span class="min-w-0 truncate">{{ column.name }}</span>
                <span v-if="column.id === setId" class="shrink-0">here</span>
              </button>
              <hr v-if="group.columns[0]?.kind === 'general' && places.length > 1" class="mx-2 my-1 border-border-strong" />
            </template>
          </div>
          <div>
            <p class="px-2 pb-0.5 pt-1.5 text-caption font-semibold text-text-subtle">Or to a topic</p>
            <button
              v-for="topic in topics"
              :key="topic.id"
              type="button"
              role="menuitem"
              tabindex="-1"
              class="focus-ring flex w-full cursor-pointer justify-between gap-2 rounded-control px-2 py-1 text-left text-small hover:bg-surface-hover"
              :class="topic.id === topicId ? 'text-text-subtle' : 'text-text'"
              :aria-current="topic.id === topicId ? 'true' : undefined"
              :aria-disabled="topic.id === topicId ? 'true' : undefined"
              :data-testid="`move-to-topic-${topic.id}`"
              @click="choose({ topicId: topic.id })"
            >
              <span class="min-w-0 truncate">{{ topic.name }}</span>
              <span v-if="topic.id === topicId" class="shrink-0">here</span>
            </button>
          </div>
        </div>
        <p class="mt-1 border-t border-border px-2 pb-0.5 pt-1.5 text-caption text-text-subtle">
          A new topic is saved at once. A new place first shows who it affects.
        </p>
      </div>
    </Transition>
  </Teleport>
</template>
