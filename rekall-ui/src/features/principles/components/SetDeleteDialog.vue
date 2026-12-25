<script setup lang="ts">
import { computed } from 'vue'
import AppConfirm from '@/components/ui/AppConfirm.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { setDeleteBlast, setDeletionLines } from '@/features/principles/lib/principle-copy'
import type { PrincipleSet } from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'

const props = defineProps<{ set: PrincipleSet }>()

const emit = defineEmits<{ close: [] }>()

const store = usePrincipleLibraryStore()
const { run, isRunning } = useAsyncAction()
const kind = computed(() => (props.set.parentId ? 'framework' : 'language'))
const lines = computed(() => setDeletionLines(props.set))
const body = computed(() => {
  const count = props.set.principles.length
  if (count === 0) return 'It holds no principle. This cannot be undone.'
  return `Its ${count} ${count === 1 ? 'principle is' : 'principles are'} deleted with it. This cannot be undone.`
})

async function confirm(): Promise<void> {
  await run(() => store.removeSet(props.set.id), `${kind.value === 'framework' ? 'Framework' : 'Language'} deleted.`)
  emit('close')
}
</script>

<template>
  <AppConfirm
    :title="`Delete the ${kind} ${set.name}?`"
    :body="body"
    :blast="setDeleteBlast(set)"
    :confirm-label="`Delete ${kind}`"
    :busy="isRunning"
    @cancel="emit('close')"
    @confirm="confirm"
  >
    <ul v-if="lines.length > 0" class="mt-3.5 overflow-hidden rounded-control border border-border" data-testid="set-delete-projects">
      <li v-for="line in lines" :key="line.projectId" class="flex items-center gap-2.5 border-t border-border px-3 py-2 text-small first:border-t-0">
        <span class="text-text">{{ line.projectTitle }}</span>
        <span class="text-text-subtle">{{ line.why }}</span>
        <span class="ml-auto whitespace-nowrap font-semibold text-text">{{ line.loses }}</span>
      </li>
    </ul>
  </AppConfirm>
</template>
