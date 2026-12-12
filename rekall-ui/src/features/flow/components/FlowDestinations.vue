<script setup lang="ts">
import { computed, ref } from 'vue'
import { nextInSequence, routeOptions, routesInto, type StepFlow } from '@/features/flow/lib/step-flow'
import type { TaskStep } from '@/features/steps/model/task-step'
import type { TaskStepId } from '@/model/branded'
import FlowDestination from './FlowDestination.vue'

/**
 * Where the selected step leads and where the work came from. A routed flow lists its routes with
 * the one the work took marked; a checklist names the step after it, or the end of the plan.
 */
const props = defineProps<{
  step: TaskStep
  flow: StepFlow
}>()

const emit = defineEmits<{
  select: [id: TaskStepId]
  edit: []
}>()

const options = computed(() => routeOptions(props.step, props.flow.steps))
const someTaken = computed(() => options.value.some((option) => option.taken))
const next = computed(() => nextInSequence(props.step, props.flow.steps))
const incoming = computed(() => routesInto(props.step, props.flow.steps))

const editKey = ref<HTMLButtonElement | null>(null)

defineExpose({ focusEdit: () => editKey.value?.focus() })

function tagOf(taken: boolean): 'Taken' | 'Alternative' | null {
  if (taken) return 'Taken'
  return someTaken.value ? 'Alternative' : null
}
</script>

<template>
  <div class="contents">
    <section v-if="!flow.isFlow" aria-labelledby="flow-next-step" class="px-2 py-3">
      <h4 id="flow-next-step" class="eyebrow mb-1 px-2">Next step</h4>
      <FlowDestination v-if="next" :step="next" @select="emit('select', next.id)" />
      <p v-else class="px-2 py-2 text-body text-text-muted" data-testid="flow-plan-end">End of plan</p>
    </section>

    <template v-else>
      <section aria-labelledby="flow-routes-out" class="px-2 py-3" data-testid="flow-routes">
        <header class="mb-1 flex items-center px-2">
          <h4 id="flow-routes-out" class="eyebrow flex-1">Routes</h4>
          <button
            ref="editKey"
            type="button"
            class="key-quiet focus-ring cursor-pointer rounded-key px-2.5 py-1 text-caption"
            data-testid="flow-edit-routes"
            @click="emit('edit')"
          >
            Edit routes
          </button>
        </header>
        <ul v-if="options.length">
          <li v-for="{ link, target, taken } in options" :key="link.id">
            <FlowDestination
              v-if="target"
              :step="target"
              :outcome="link.outcome"
              :tag="tagOf(taken)"
              @select="emit('select', target.id)"
            />
            <p v-else class="flex items-baseline gap-2 px-2 py-2 text-body text-text-muted" data-testid="flow-route-end">
              <code class="font-mono text-caption" :class="taken ? 'text-accent' : ''">{{ link.outcome }}</code>
              <span class="text-micro text-text-subtle">{{ tagOf(taken) }}</span>
              <span>{{ link.toStepId === null ? 'End of plan' : 'A step that is gone' }}</span>
            </p>
          </li>
        </ul>
        <p v-else class="px-2 py-2 text-caption text-text-subtle">
          No routes out. Reaching this step ends the flow at End.
        </p>
      </section>

      <section aria-labelledby="flow-routes-in" class="border-t border-border px-2 py-3">
        <h4 id="flow-routes-in" class="eyebrow mb-1 px-2">Reached from</h4>
        <ul v-if="incoming.length">
          <li v-for="{ link, source } in incoming" :key="link.id">
            <FlowDestination :step="source" :outcome="link.outcome" @select="emit('select', source.id)" />
          </li>
        </ul>
        <p v-else class="px-2 py-2 text-caption text-text-subtle">No route leads here.</p>
      </section>
    </template>
  </div>
</template>
