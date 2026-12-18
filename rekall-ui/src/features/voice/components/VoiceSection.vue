<script setup lang="ts">
import AppSelect from '@/components/ui/AppSelect.vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import FormRow from '@/components/ui/FormRow.vue'
import { useSettingFeedback } from '@/features/settings/composables/useSettingFeedback'
import { VOICE_LANGUAGES } from '@/features/voice/model/voice'
import { useDictationStore } from '@/features/voice/store/dictation.store'

const dictation = useDictationStore()
const { message, announce } = useSettingFeedback()

function chooseLanguage(language: string): void {
  if (dictation.language === language) return
  announce(dictation.selectLanguage(language) ? 'Saved' : 'Could not save your language')
}
</script>

<template>
  <FormPanel title="Dictation">
    <FormRow
      label="Language"
      label-for="dictation-language"
      hint="Rekall transcribes on this Mac. The first session in a language may download its Apple speech model."
    >
      <div>
        <AppSelect
          id="dictation-language"
          :model-value="dictation.language"
          :options="VOICE_LANGUAGES"
          :disabled="dictation.isOn"
          @update:model-value="chooseLanguage"
        />
        <p v-if="message" role="status" class="mt-2 text-small text-text-muted">{{ message }}</p>
      </div>
    </FormRow>
  </FormPanel>
</template>
