<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import { isTicked } from '@/features/principles/lib/project-choice'
import type {
  LibraryPrinciple,
  PrincipleChoiceInput,
  PrincipleSet,
  PrincipleTopic
} from '@/features/principles/model/principles'
import type { PrincipleId } from '@/model/branded'

const props = defineProps<{
  set: PrincipleSet
  topics: readonly PrincipleTopic[]
  choice: PrincipleChoiceInput
  busy: boolean
}>()

const emit = defineEmits<{
  tick: [ids: readonly PrincipleId[], ticked: boolean]
  whole: []
  done: []
}>()

interface TopicRow {
  readonly topic: PrincipleTopic
  readonly principles: readonly LibraryPrinciple[]
  readonly ticked: number
}

const whole = computed(() => props.choice.setIds.includes(props.set.id))

const rows = computed((): TopicRow[] =>
  props.topics
    .map((topic) => {
      const principles = props.set.principles.filter((principle) => principle.topicId === topic.id)
      const ticked = principles.filter((principle) => isTicked(props.choice, props.set, principle.id)).length
      return { topic, principles, ticked }
    })
    .filter((row) => row.principles.length > 0)
)

function summary(row: TopicRow): string {
  if (row.ticked === 0) return 'none ticked'
  if (row.ticked === row.principles.length) return `all ${row.ticked} ticked`
  return `${row.ticked} of ${row.principles.length} ticked`
}

function tickTopic(row: TopicRow, ticked: boolean): void {
  emit('tick', row.principles.map((principle) => principle.id), ticked)
}
</script>

<template>
  <section class="overflow-hidden rounded-card border border-border bg-surface" :aria-label="`Choosing from ${set.name}`" data-testid="choosing-panel">
    <header class="flex flex-wrap items-center gap-2.5 border-b border-border px-4 py-3">
      <div class="min-w-0 flex-1">
        <h3 class="text-title font-semibold text-text">Choosing from {{ set.name }}</h3>
        <p class="mt-0.5 text-caption text-text-subtle">
          {{ whole ? 'Untick what this project leaves out.' : 'Tick a principle, or a whole topic.' }} Each tick is saved as you make it.
        </p>
      </div>
      <AppButton v-if="!whole" size="sm" :disabled="busy" data-testid="choosing-whole" @click="emit('whole')">
        Take {{ set.name }} whole
      </AppButton>
      <AppButton size="sm" variant="ghost" data-testid="choosing-done" @click="emit('done')">Done</AppButton>
    </header>

    <p v-if="rows.length === 0" class="px-4 py-4 text-small text-text-subtle">
      {{ set.name }} holds no principle yet.
    </p>
    <div v-for="row in rows" :key="row.topic.id" class="pickrow">
      <div class="topic">
        <AppCheckbox
          neutral
          class="items-start!"
          :model-value="row.ticked === row.principles.length"
          :mixed="row.ticked > 0 && row.ticked < row.principles.length"
          :disabled="busy"
          :label="row.topic.name"
          :data-testid="`tick-topic-${row.topic.id}`"
          @update:model-value="tickTopic(row, $event)"
        >
          <template #label>
            <span>
              <b class="block font-semibold text-text">{{ row.topic.name }}</b>
              <small class="block text-caption text-text-subtle">{{ summary(row) }}</small>
            </span>
          </template>
        </AppCheckbox>
      </div>
      <ul class="px-2 py-1.5">
        <li v-for="principle in row.principles" :key="principle.id" class="rounded-control px-2 py-1 hover:bg-surface-raised">
          <AppCheckbox
            neutral
            class="w-full"
            :model-value="isTicked(choice, set, principle.id)"
            :disabled="busy"
            :label="principle.title"
            :data-testid="`tick-${principle.id}`"
            @update:model-value="emit('tick', [principle.id], $event)"
          >
            <template #label>
              <span :class="isTicked(choice, set, principle.id) ? 'text-text' : 'text-text-muted'">{{ principle.title }}</span>
            </template>
          </AppCheckbox>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.pickrow {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  border-top: 1px solid var(--color-border);
}

.pickrow:first-of-type {
  border-top: 0;
}

.topic {
  padding: 10px 16px;
  border-right: 1px solid var(--color-border);
}

@container principles (width < 46rem) {
  .pickrow {
    grid-template-columns: minmax(0, 1fr);
  }

  .topic {
    border-right: 0;
    background: var(--color-canvas);
  }
}
</style>
