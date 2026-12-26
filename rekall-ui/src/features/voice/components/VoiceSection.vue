<script setup lang="ts">
import AppSelect from '@/components/ui/AppSelect.vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import FormRow from '@/components/ui/FormRow.vue'
import { useSettingFeedback } from '@/composables/useSettingFeedback'
import { VOICE_LANGUAGES } from '@/features/voice/model/voice'
import { useDictationStore } from '@/features/voice/store/dictation.store'

const dictation = useDictationStore()
const { announce, announceFailure } = useSettingFeedback()

function chooseLanguage(language: string): void {
  if (dictation.language === language) return
  if (dictation.selectLanguage(language)) announce('Saved')
  else announceFailure('Could not save your language')
}
</script>

<template>
  <FormPanel flush aria-label="Dictation">
    <FormRow
      label="Language"
      label-for="dictation-language"
      hint="Rekall transcribes on this Mac. The first session in a language may download its Apple speech model."
    >
      <AppSelect
        id="dictation-language"
        :model-value="dictation.language"
        :options="VOICE_LANGUAGES"
        :disabled="dictation.isOn"
        @update:model-value="chooseLanguage"
      />
    </FormRow>
  </FormPanel>
</template>
