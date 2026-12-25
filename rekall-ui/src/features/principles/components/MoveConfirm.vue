<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import type { ImpactLine, MoveOutcome } from '@/features/principles/lib/move-impact'

const VERBS: Readonly<Record<MoveOutcome, string>> = {
  keeps: 'keeps it',
  starts: 'starts receiving it',
  stops: 'stops receiving it'
}

defineProps<{
  title: string
  from: string
  to: string
  topic: string
  lines: readonly ImpactLine[]
  busy?: boolean
}>()

const emit = defineEmits<{ cancel: []; confirm: [] }>()

const cancelButton = ref<InstanceType<typeof AppButton> | null>(null)

onMounted(async () => {
  await nextTick()
  ;(cancelButton.value?.$el as HTMLElement | undefined)?.focus()
})
</script>

<template>
  <AppDialog :label="`Move to ${to}`" role="alertdialog" panel-class="max-w-[520px]" return-focus @dismiss="emit('cancel')">
    <h2 class="border-b border-border px-5 py-3.5 text-title font-semibold text-text">Move “{{ title }}” to {{ to }}?</h2>
    <div class="flex flex-col gap-3.5 px-5 py-4" data-testid="move-confirm">
      <p>It moves from {{ from }} to {{ to }}, under {{ topic }}.</p>
      <ul v-if="lines.length > 0" class="overflow-hidden rounded-control border border-border">
        <li v-for="line in lines" :key="line.projectId" class="flex items-center gap-2.5 border-t border-border px-3 py-2 text-small first:border-t-0">
          <span class="grid size-[18px] shrink-0 place-items-center rounded-key border border-border-strong bg-surface-hover text-micro font-semibold text-text" aria-hidden="true">
            {{ line.projectTitle.charAt(0).toUpperCase() }}
          </span>
          <span class="text-text">{{ line.projectTitle }}</span>
          <span class="text-text-subtle">{{ line.why }}</span>
          <span class="ml-auto whitespace-nowrap font-semibold text-text">{{ VERBS[line.outcome] }}</span>
        </li>
      </ul>
      <p v-else class="text-small">No project receives it either way.</p>
      <p class="text-caption text-text-subtle">Sessions already running keep what they loaded.</p>
    </div>
    <div class="flex justify-end gap-2 border-t border-border bg-canvas px-5 py-3">
      <AppButton ref="cancelButton" variant="ghost" size="sm" data-testid="move-cancel" @click="emit('cancel')">Cancel</AppButton>
      <AppButton variant="primary" size="sm" :disabled="busy" data-testid="move-accept" @click="emit('confirm')">
        Move to {{ to }}
      </AppButton>
    </div>
  </AppDialog>
</template>
