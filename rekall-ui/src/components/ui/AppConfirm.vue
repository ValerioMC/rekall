<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'

withDefaults(
  defineProps<{
    title: string
    body: string
    blast: string
    confirmLabel: string
    busy?: boolean
  }>(),
  { busy: false }
)

const emit = defineEmits<{ cancel: []; confirm: [] }>()

const cancelButton = ref<InstanceType<typeof AppButton> | null>(null)

onMounted(async () => {
  await nextTick()
  ;(cancelButton.value?.$el as HTMLElement | undefined)?.focus()
})
</script>

<template>
  <AppDialog :label="title" role="alertdialog" panel-class="max-w-[440px]" return-focus @dismiss="emit('cancel')">
    <div class="p-5">
      <h2 class="mb-2 text-title font-semibold text-text">{{ title }}</h2>
      <p class="text-body leading-relaxed text-text-muted">{{ body }}</p>
      <slot />
      <p class="mt-3.5 rounded-control border border-danger bg-danger-soft px-3.5 py-2.5 text-small text-danger" data-testid="confirm-blast">
        {{ blast }}
      </p>
    </div>
    <div class="flex justify-end gap-2 border-t border-border bg-canvas px-5 py-3">
      <AppButton ref="cancelButton" variant="ghost" size="sm" @click="emit('cancel')">
        Keep it
      </AppButton>
      <AppButton variant="danger" size="sm" :disabled="busy" @click="emit('confirm')">
        {{ confirmLabel }}
      </AppButton>
    </div>
  </AppDialog>
</template>
