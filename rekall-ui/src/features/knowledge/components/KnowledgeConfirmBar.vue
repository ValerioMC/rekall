<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'

/** A delete asked about in place, where the thing is, with the key that keeps it holding the focus. */
defineProps<{ keepLabel: string; confirmLabel: string }>()

const emit = defineEmits<{ keep: []; confirm: [] }>()

const keepKey = ref<InstanceType<typeof AppButton> | null>(null)

onMounted(async () => {
  await nextTick()
  ;(keepKey.value?.$el as HTMLElement | undefined)?.focus()
})
</script>

<template>
  <div
    class="flex flex-wrap items-center justify-end gap-2.5 border-b border-border bg-danger-soft px-5 py-2.5 text-small text-text"
    role="alertdialog"
    :aria-label="confirmLabel"
    data-testid="confirm-bar"
    @keydown.esc.stop.prevent="emit('keep')"
  >
    <p class="min-w-0 flex-1"><slot /></p>
    <AppButton ref="keepKey" size="sm" variant="ghost" data-testid="confirm-keep" @click="emit('keep')">{{ keepLabel }}</AppButton>
    <AppButton size="sm" variant="danger" data-testid="confirm-delete" @click="emit('confirm')">{{ confirmLabel }}</AppButton>
  </div>
</template>
