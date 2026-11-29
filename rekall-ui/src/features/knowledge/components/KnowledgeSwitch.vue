<script setup lang="ts">
import { ref, useId } from 'vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'

/** One knowledge choice of a project, saved as it is switched and shown back as saved when the save is refused. */
const props = defineProps<{ modelValue: boolean; label: string; save: (enabled: boolean) => Promise<void> }>()

const { run, isRunning } = useAsyncAction()
const description = useId()
const wanted = ref<boolean | null>(null)

async function set(enabled: boolean): Promise<void> {
  if (isRunning.value) return
  wanted.value = enabled
  await run(() => props.save(enabled), 'Saved')
  wanted.value = null
}
</script>

<template>
  <div class="flex items-start gap-3.5">
    <AppSwitch class="mt-0.5" :model-value="wanted ?? modelValue" :label="label" :described-by="description" @update:model-value="set" />
    <div class="min-w-0 flex-1">
      <h3 class="text-body font-semibold text-text">{{ label }}</h3>
      <p :id="description" class="mt-1 max-w-[70ch] text-small leading-relaxed text-text-muted"><slot /></p>
    </div>
  </div>
</template>
