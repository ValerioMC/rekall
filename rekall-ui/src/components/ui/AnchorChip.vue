<script setup lang="ts">
import { rkCommand } from '@/common/format/rk-command'
import { useToastStore } from '@/stores/toast.store'

/** An anchor as a chip that copies its `/rk` command when pressed. */
const props = defineProps<{ anchor: string }>()

const toast = useToastStore()

async function copy(): Promise<void> {
  await navigator.clipboard?.writeText(rkCommand(props.anchor))
  toast.notify(`Copied ${rkCommand(props.anchor)}`)
}
</script>

<template>
  <button
    type="button"
    class="focus-ring anchor-chip max-w-full cursor-pointer truncate px-1.5 py-px text-caption transition-colors duration-(--motion-quick) hover:text-anchor-strong"
    :title="`Copy ${rkCommand(anchor)}`"
    data-testid="anchor-chip"
    @click="copy"
  >
    {{ anchor }}
  </button>
</template>
