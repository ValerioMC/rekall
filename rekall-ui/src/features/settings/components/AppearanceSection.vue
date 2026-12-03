<script setup lang="ts">
import { storeToRefs } from 'pinia'
import FormPanel from '@/components/ui/FormPanel.vue'
import FormRow from '@/components/ui/FormRow.vue'
import SegmentedControl, { type SegmentOption } from '@/components/ui/SegmentedControl.vue'
import { useSettingFeedback } from '@/features/settings/composables/useSettingFeedback'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { useProjectTasksStore } from '@/features/project/store/projectTasks.store'
import { SCALES, TASK_WIDTHS, type Motion, type TaskWidth } from '@/common/config/ui-preferences'
import { TASK_WIDTH_LABEL } from '@/features/task/model/task-width'
import type { ProjectTaskDensity } from '@/features/project/model/project-task-list'

const preferences = usePreferencesStore()
const projectTasks = useProjectTasksStore()
const { motion, scale, taskWidth } = storeToRefs(preferences)
const { density } = storeToRefs(projectTasks)
const { message, announce } = useSettingFeedback()

const DENSITY: readonly SegmentOption<ProjectTaskDensity>[] = [
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'compact', label: 'Compact' }
]
const MOTION: readonly SegmentOption<Motion>[] = [
  { value: 'full', label: 'Full' },
  { value: 'reduced', label: 'Reduced' }
]
const WIDTH_OPTIONS: readonly SegmentOption<TaskWidth>[] = TASK_WIDTHS.map((value) => ({ value, label: TASK_WIDTH_LABEL[value] }))
const SCALE_OPTIONS: readonly SegmentOption<string>[] = SCALES.map((value) => ({ value: String(value), label: `${value}%` }))

function chooseDensity(value: ProjectTaskDensity): void {
  if (density.value === value) return
  density.value = value
  announce('Saved')
}

function chooseMotion(value: Motion): void {
  if (motion.value === value) return
  motion.value = value
  announce(value === 'reduced' ? 'Reduced motion on' : 'Full motion on')
}

function chooseScale(value: string): void {
  const next = SCALES.find((candidate) => String(candidate) === value)
  if (!next || next === scale.value) return
  scale.value = next
  announce('Saved')
}

function chooseWidth(value: TaskWidth): void {
  if (taskWidth.value === value) return
  taskWidth.value = value
  announce('Saved')
}
</script>

<template>
  <FormPanel title="Appearance" aria-label="Appearance" data-testid="appearance-section">
    <template #status>
      <Transition name="fade-quick" @leave="(_element, done) => done()">
        <span v-if="message" :key="message" class="text-caption text-safe" role="status" aria-live="polite" data-testid="appearance-feedback">
          {{ message }}
        </span>
      </Transition>
    </template>
    <FormRow label="Density" hint="How tall a row of a project's task list is.">
      <SegmentedControl :model-value="density" :options="DENSITY" label="Density" @update:model-value="chooseDensity" />
    </FormRow>
    <FormRow label="Motion" hint="Reduced stops the loops, the running comet, the tube sheen and the session pulse. Every state change still shows.">
      <SegmentedControl :model-value="motion" :options="MOTION" label="Motion" @update:model-value="chooseMotion" />
    </FormRow>
    <FormRow label="Text scale" hint="Scales every size in the console.">
      <SegmentedControl :model-value="String(scale)" :options="SCALE_OPTIONS" label="Text scale" @update:model-value="chooseScale" />
    </FormRow>
    <FormRow label="Page width" hint="How wide a document reads. One choice for every document.">
      <SegmentedControl :model-value="taskWidth" :options="WIDTH_OPTIONS" label="Page width" @update:model-value="chooseWidth" />
    </FormRow>
  </FormPanel>
</template>
