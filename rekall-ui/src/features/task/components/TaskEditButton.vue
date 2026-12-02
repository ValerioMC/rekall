<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import { useTaskEditor } from '@/features/catalog/composables/useTaskEditor'
import { isEpic, type Task } from '@/features/catalog/model/catalog'

const props = defineProps<{ task: Task; compact?: boolean }>()
const editor = useTaskEditor()
const label = computed(() => isEpic(props.task) ? 'Edit epic' : 'Edit task')
const accessibleLabel = computed(() => props.compact ? `${label.value} ${props.task.code}` : label.value)
</script>

<template>
  <AppButton
    :variant="compact ? 'quiet' : 'secondary'"
    :size="compact ? 'icon' : 'sm'"
    :class="compact && '!size-7'"
    :aria-label="accessibleLabel"
    :title="accessibleLabel"
    data-testid="task-edit"
    @click="editor.editTask(task)"
  >
    <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="m3 10-.8 3.8 3.8-.8 7-7a1.2 1.2 0 0 0 0-1.7L11.7 3a1.2 1.2 0 0 0-1.7 0zM9 4l3 3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <span v-if="!compact">{{ label }}</span>
  </AppButton>
</template>
