<script setup lang="ts" generic="Value extends string">
import { computed } from 'vue'
import FormRow from '@/components/ui/FormRow.vue'
import SegmentedControl, { type SegmentOption } from '@/components/ui/SegmentedControl.vue'
import type { ProjectChoice } from '@/features/voice/composables/useProjectVoiceChoice'

const props = defineProps<{
  label: string
  hint: string
  options: readonly SegmentOption<Value>[]
  inherited: Value
  disabled?: boolean
}>()

const choice = defineModel<ProjectChoice<Value>>({ required: true })

const choices = computed<readonly SegmentOption<ProjectChoice<Value>>[]>(() => {
  const applicationLabel = props.options.find(({ value }) => value === props.inherited)?.label
  return [{ value: 'default', label: `Default · ${applicationLabel}` }, ...props.options]
})
</script>

<template>
  <FormRow :label="label" :hint="hint" :tag="choice === 'default' ? undefined : 'Set here'" :disabled="disabled" stacks-when-narrow>
    <SegmentedControl v-model="choice" class="tabular-nums" :options="choices" :label="label" :disabled="disabled" first-apart />
  </FormRow>
</template>
