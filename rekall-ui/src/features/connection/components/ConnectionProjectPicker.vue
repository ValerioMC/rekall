<script setup lang="ts">
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import type { ProjectId } from '@/model/branded'

/** The projects of one chosen company, to tick the ones that use the new connection. */
const props = defineProps<{
  companyName: string
  projects: readonly { readonly id: ProjectId; readonly title: string }[]
  modelValue: readonly ProjectId[]
}>()
const emit = defineEmits<{ 'update:modelValue': [projectIds: readonly ProjectId[]] }>()

function toggle(projectId: ProjectId, on: boolean): void {
  const rest = props.modelValue.filter((known) => known !== projectId)
  emit('update:modelValue', on ? [...rest, projectId] : rest)
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-4.5 gap-y-1.5" role="group" :aria-label="`Projects of ${companyName} to bind it to`" data-testid="project-picker">
    <p v-if="!projects.length" class="text-caption text-text-subtle" data-testid="project-picker-empty">It has no active project yet.</p>
    <template v-else>
      <span class="text-caption text-text-subtle">Bind it now to</span>
      <AppCheckbox
        v-for="project in projects"
        :key="project.id"
        class="text-small"
        :model-value="modelValue.includes(project.id)"
        :label="project.title"
        data-testid="project-option"
        @update:model-value="toggle(project.id, $event)"
      />
    </template>
  </div>
</template>
