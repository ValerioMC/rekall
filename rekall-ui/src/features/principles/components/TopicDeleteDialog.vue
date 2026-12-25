<script setup lang="ts">
import { computed, ref } from 'vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import type { PrincipleTopic } from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { asPrincipleTopicId } from '@/model/branded'

const props = defineProps<{ topic: PrincipleTopic; others: readonly PrincipleTopic[]; count: number }>()

const emit = defineEmits<{ close: [] }>()

const store = usePrincipleLibraryStore()
const { run, isRunning } = useAsyncAction()
const target = ref<string>(props.others.at(-1)?.id ?? '')
const options = computed(() => props.others.map((other) => ({ value: other.id, label: other.name })))
const body = computed(() => {
  if (props.count === 0) return 'No principle of the library is filed under it.'
  const noun = props.count === 1 ? 'principle stays where it is written and moves' : 'principles stay where they are written and move'
  return `Its ${props.count} ${noun} to another row.`
})

async function confirm(): Promise<void> {
  const moveTo = asPrincipleTopicId(target.value)
  await run(() => store.removeTopic(props.topic.id, moveTo), 'Topic deleted.')
  emit('close')
}
</script>

<template>
  <AppConfirm
    :title="`Delete the topic ${topic.name}?`"
    :body="body"
    :blast="`Principles that are a project’s own and filed under ${topic.name} move too.`"
    confirm-label="Delete and move"
    :busy="isRunning"
    @cancel="emit('close')"
    @confirm="confirm"
  >
    <label class="mt-3.5 block text-caption font-semibold text-text-subtle">
      Move them to
      <AppSelect v-model="target" class="mt-1.5 font-normal" :options="options" aria-label="Move them to" data-testid="topic-delete-target" />
    </label>
  </AppConfirm>
</template>
