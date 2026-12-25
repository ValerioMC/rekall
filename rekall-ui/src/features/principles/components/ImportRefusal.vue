<script setup lang="ts">
import { computed } from 'vue'

const NOT_PRINCIPLES = 'This is not a principles file.'
const NEWER_REKALL = 'This file was written by a newer Rekall.'

const props = defineProps<{ fileName: string | null; message: string }>()

const advice = computed(() => {
  if (props.fileName === null) return 'nothing-read'
  if (props.message === NEWER_REKALL) return 'update'
  return props.message === NOT_PRINCIPLES ? 'other-file' : 'export-again'
})
</script>

<template>
  <div class="refusal" role="alert" data-testid="import-refusal">
    <svg class="mt-0.5 size-3.5 shrink-0 text-danger" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 4L21 19H3zM12 10v4M12 16.6v.1" />
    </svg>
    <div class="min-w-0">
      <strong class="font-semibold text-text">{{ message }}</strong>
      <p class="mt-0.5 text-small text-pretty">
        <template v-if="advice === 'nothing-read'">Nothing was read. Drop only the file that <b>Export</b> wrote.</template>
        <template v-else-if="advice === 'update'">Update this Rekall, then choose <code>{{ fileName }}</code> again.</template>
        <template v-else-if="advice === 'other-file'">
          <code>{{ fileName }}</code> was not read. Choose the file that <b>Export</b> writes in a project’s Principles tab.
        </template>
        <template v-else><code>{{ fileName }}</code> was not imported. Choose another file, or export it again.</template>
      </p>
    </div>
  </div>
</template>

<style scoped>
.refusal {
  display: flex;
  gap: 10px;
  margin-bottom: 14px;
  padding: 11px 14px;
  border: 1px solid color-mix(in srgb, var(--color-danger) 40%, transparent);
  border-radius: var(--radius-control);
  background: var(--color-danger-soft);
  overflow-wrap: anywhere;
  animation: given-back var(--motion-slow) var(--ease-enter);
}

b {
  color: var(--color-text);
  font-weight: 600;
}

@keyframes given-back {
  from {
    opacity: 0;
    transform: translateY(18px);
  }
}
</style>
