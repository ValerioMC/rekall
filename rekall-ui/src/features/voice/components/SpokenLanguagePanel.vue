<script setup lang="ts">
import { computed } from 'vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import FormRow from '@/components/ui/FormRow.vue'
import { useVoiceChoice } from '@/features/voice/composables/useVoiceChoice'
import { readVoiceLanguage } from '@/features/voice/lib/voice-storage'
import { VOICE_LANGUAGES } from '@/features/voice/model/voice'
import { useDictationStore } from '@/features/voice/store/dictation.store'

const props = defineProps<{ canDictate: boolean }>()

const dictation = useDictationStore()
const language = useVoiceChoice<string>(() => readVoiceLanguage(), dictation.selectLanguage)
const hint = computed(() =>
  props.canDictate
    ? 'What you speak, in Talk and in dictation. It is recognised on this Mac: a new language may download its Apple speech model first.'
    : 'The language the answers are read in.'
)

function showSavedLanguage(event: Event): void {
  (event.target as HTMLSelectElement).value = language.value
}
</script>

<template>
  <FormPanel flush aria-label="Language">
    <FormRow label="Language" label-for="dictation-language" :hint="hint">
      <AppSelect
        id="dictation-language"
        v-model="language"
        :options="VOICE_LANGUAGES"
        :disabled="dictation.isOn"
        @change="showSavedLanguage"
      />
    </FormRow>
  </FormPanel>
</template>
