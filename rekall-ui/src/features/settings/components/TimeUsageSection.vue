<script setup lang="ts">
import { ref } from 'vue'
import { storeToRefs } from 'pinia'
import FormPanel from '@/components/ui/FormPanel.vue'
import FormRow from '@/components/ui/FormRow.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { USAGE_WARNING_RANGE, WORKDAY_GOAL_RANGE } from '@/common/config/ui-preferences'
import { useSettingFeedback } from '@/features/settings/composables/useSettingFeedback'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'

const preferences = usePreferencesStore()
const { workdayGoalHours, usageWarningPercent } = storeToRefs(preferences)
const { message, announce } = useSettingFeedback()

const workdayNote = ref<string | null>(null)
const usageNote = ref<string | null>(null)

function updateWorkdayGoal(raw: string): void {
  const parsed = Number(raw)
  preferences.setWorkdayGoal(parsed)
  if (!raw.trim() || !Number.isFinite(parsed) || parsed < WORKDAY_GOAL_RANGE.min || parsed > WORKDAY_GOAL_RANGE.max) {
    workdayNote.value = `Held between ${WORKDAY_GOAL_RANGE.min} and ${WORKDAY_GOAL_RANGE.max} hours`
    return
  }
  workdayNote.value = null
  announce('Saved')
}

function updateUsageWarning(raw: string): void {
  const parsed = Number(raw)
  preferences.setUsageWarning(parsed)
  if (!raw.trim() || !Number.isFinite(parsed) || parsed < USAGE_WARNING_RANGE.min || parsed > USAGE_WARNING_RANGE.max) {
    usageNote.value = `Held between ${USAGE_WARNING_RANGE.min}% and ${USAGE_WARNING_RANGE.max}%`
    return
  }
  usageNote.value = null
  announce('Saved')
}
</script>

<template>
  <FormPanel title="Time and usage" aria-label="Time and usage" data-testid="time-usage-section">
    <template #status>
      <Transition name="fade-quick" @leave="(_element, done) => done()">
        <span v-if="message" class="text-caption text-safe" role="status" aria-live="polite" data-testid="time-usage-feedback">
          {{ message }}
        </span>
      </Transition>
    </template>
    <FormRow label="Workday goal, in hours" label-for="workday-goal" :hint="`The dashed line on the time report. From ${WORKDAY_GOAL_RANGE.min} to ${WORKDAY_GOAL_RANGE.max}.`">
      <div class="flex flex-col items-end gap-1">
        <div class="w-24">
          <AppInput
            id="workday-goal"
            type="number"
            mono
            :min="WORKDAY_GOAL_RANGE.min"
            :max="WORKDAY_GOAL_RANGE.max"
            :aria-invalid="workdayNote ? 'true' : undefined"
            :model-value="workdayGoalHours"
            @update:model-value="updateWorkdayGoal"
          />
        </div>
        <Transition name="fade-quick" @leave="(_element, done) => done()">
          <p v-if="workdayNote" class="text-caption text-warn" role="status" data-testid="workday-goal-note">{{ workdayNote }}</p>
        </Transition>
      </div>
    </FormRow>
    <FormRow label="Warn when account usage reaches, in percent" label-for="usage-warning" :hint="`The account usage meters in the header turn amber from this point. From ${USAGE_WARNING_RANGE.min} to ${USAGE_WARNING_RANGE.max}.`">
      <div class="flex flex-col items-end gap-1">
        <div class="w-24">
          <AppInput
            id="usage-warning"
            type="number"
            mono
            :min="USAGE_WARNING_RANGE.min"
            :max="USAGE_WARNING_RANGE.max"
            :aria-invalid="usageNote ? 'true' : undefined"
            :model-value="usageWarningPercent"
            @update:model-value="updateUsageWarning"
          />
        </div>
        <Transition name="fade-quick" @leave="(_element, done) => done()">
          <p v-if="usageNote" class="text-caption text-warn" role="status" data-testid="usage-warning-note">{{ usageNote }}</p>
        </Transition>
      </div>
    </FormRow>
  </FormPanel>
</template>
