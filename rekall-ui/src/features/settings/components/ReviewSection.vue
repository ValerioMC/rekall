<script setup lang="ts">
import { storeToRefs } from 'pinia'
import FormPanel from '@/components/ui/FormPanel.vue'
import FormRow from '@/components/ui/FormRow.vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import { useSettingFeedback } from '@/features/settings/composables/useSettingFeedback'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'

const { reviewAutoAdvance, reviewConfirmSendBack } = storeToRefs(usePreferencesStore())
const { message, announce } = useSettingFeedback()

function setAutoAdvance(value: boolean): void {
  reviewAutoAdvance.value = value
  announce('Saved')
}

function setConfirmSendBack(value: boolean): void {
  reviewConfirmSendBack.value = value
  announce('Saved')
}
</script>

<template>
  <FormPanel title="Review" aria-label="Review" data-testid="review-section">
    <template #status>
      <Transition name="fade-quick" @leave="(_element, done) => done()">
        <span v-if="message" class="text-caption text-safe" role="status" aria-live="polite" data-testid="review-feedback">
          {{ message }}
        </span>
      </Transition>
    </template>
    <FormRow label="Open the next item after a decision" hint="Off leaves nothing selected on Review until you pick the next item.">
      <AppSwitch :model-value="reviewAutoAdvance" label="Open the next item after a decision" @update:model-value="setAutoAdvance" />
    </FormRow>
    <FormRow label="Confirm send-back on task pages" hint="Ask for confirmation from the task page or project’s task list. Review opens its feedback form every time.">
      <AppSwitch :model-value="reviewConfirmSendBack" label="Confirm send-back on task pages" @update:model-value="setConfirmSendBack" />
    </FormRow>
  </FormPanel>
</template>
