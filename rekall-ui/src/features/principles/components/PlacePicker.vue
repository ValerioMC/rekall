<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import type { PlaceGroup } from '@/features/principles/lib/places'
import type { PlaceKind, PrincipleTopic } from '@/features/principles/model/principles'
import type { PrincipleTopicId } from '@/model/branded'

const KIND_LABEL: Readonly<Record<PlaceKind, string>> = {
  general: 'any language',
  language: 'language',
  framework: 'framework',
  own: 'project'
}

const props = defineProps<{
  groups: readonly PlaceGroup[]
  topics: readonly PrincipleTopic[]
  setId: string | null
  topicId: PrincipleTopicId | null
}>()

const emit = defineEmits<{ select: [setId: string | null, topicId: PrincipleTopicId | null] }>()

const name = useId()

function groupHolding(setId: string | null): string | null {
  return props.groups.find((group) => group.columns.some((column) => column.id === setId))?.id ?? null
}

const groupId = ref(groupHolding(props.setId) ?? props.groups[0]?.id ?? '')

watch(
  () => props.setId,
  (setId) => {
    groupId.value = groupHolding(setId) ?? groupId.value
  }
)

const group = computed(() => props.groups.find((candidate) => candidate.id === groupId.value) ?? props.groups[0])
const groupOptions = computed(() => props.groups.map((candidate) => ({ value: candidate.id, label: candidate.name })))

function switchGroup(next: string): void {
  groupId.value = next
  emit('select', props.topicId ? next : null, props.topicId)
}
</script>

<template>
  <div class="flex flex-col gap-2" data-testid="place-picker">
    <AppSelect
      v-if="groups.length > 1"
      class="w-56"
      :model-value="groupId"
      :options="groupOptions"
      aria-label="General or a language"
      data-testid="place-language"
      @update:model-value="switchGroup"
    />
    <div class="overflow-x-auto rounded-card border border-border bg-canvas">
      <table class="w-full border-collapse">
        <thead>
          <tr class="border-b border-border-strong">
            <th class="px-3 py-2 text-left text-small font-medium text-text" scope="col">Topic</th>
            <th v-for="column in group?.columns" :key="column.id" class="whitespace-nowrap p-2 text-small font-medium text-text" scope="col">
              {{ column.name }}
              <small class="block text-micro font-normal text-text-subtle">{{ KIND_LABEL[column.kind] }}</small>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="topic in topics" :key="topic.id" class="border-t border-border" :class="topic.id === topicId && 'bg-surface'">
            <th class="px-3 py-1.5 text-left font-normal" scope="row">
              <span class="block text-small font-medium text-text">{{ topic.name }}</span>
              <span v-if="topic.hint" class="block text-micro leading-snug text-text-subtle">{{ topic.hint }}</span>
            </th>
            <td v-for="column in group?.columns" :key="column.id" class="w-[17%] border-l border-border p-[3px]">
              <label class="square" :class="column.id === setId && topic.id === topicId && 'chosen'">
                <input
                  type="radio"
                  class="sr-only"
                  :name="name"
                  :checked="column.id === setId && topic.id === topicId"
                  :data-testid="`place-${column.id}-${topic.id}`"
                  @change="emit('select', column.id, topic.id)"
                />
                <span v-if="column.id === setId && topic.id === topicId" class="land">✓ here</span>
                <span v-else>{{ column.counts[topic.id] ? `${column.counts[topic.id]} here` : 'empty' }}</span>
                <span class="sr-only">{{ column.name }}, {{ topic.name }}</span>
              </label>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.square {
  display: grid;
  place-items: center;
  min-height: 34px;
  border: 1px solid transparent;
  border-radius: var(--radius-control);
  color: var(--color-text-muted);
  font-size: var(--text-caption);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.square:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.square:has(input:focus-visible) {
  outline: 2px solid var(--color-accent);
}

.chosen {
  border-color: var(--color-text);
  background: var(--color-surface-hover);
  color: var(--color-text);
  font-weight: 600;
}

:root:not([data-motion='reduced']) .land {
  animation: land var(--motion-move) var(--ease-enter) both;
}

@keyframes land {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
}
</style>
