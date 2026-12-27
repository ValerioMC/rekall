<script setup lang="ts">
import { computed } from 'vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import ProjectChoiceRow from '@/features/voice/components/ProjectChoiceRow.vue'
import { useProjectVoiceChoice } from '@/features/voice/composables/useProjectVoiceChoice'
import { readVoiceLanguage } from '@/features/voice/lib/voice-storage'
import { LANGUAGE_OWN_NAME, VOICE_LANGUAGES } from '@/features/voice/model/voice'
import { useDictationStore } from '@/features/voice/store/dictation.store'
import type { ProjectId } from '@/model/branded'

const OPTIONS = VOICE_LANGUAGES.map(({ value }) => ({ value, label: LANGUAGE_OWN_NAME[value] }))

const props = defineProps<{ projectId: ProjectId; canDictate: boolean }>()

const dictation = useDictationStore()
const language = useProjectVoiceChoice('language', () => props.projectId, (spoken) => dictation.selectLanguage(spoken, props.projectId))
const inherited = computed(() => readVoiceLanguage())
const hint = computed(() =>
  props.canDictate ? 'What you speak in Talk and in dictation, and what answers are read in.' : 'The language the answers are read in.'
)
</script>

<template>
  <FormPanel flush aria-label="Language">
    <ProjectChoiceRow
      v-model="language"
      label="Language"
      :hint="hint"
      :options="OPTIONS"
      :inherited="inherited"
      :disabled="dictation.isOn"
      data-testid="project-voice-language"
    />
  </FormPanel>
</template>
