<script setup lang="ts">
import { nativeSpeech } from '@/features/voice/api/speech.api'
import { nativeVoice } from '@/features/voice/api/voice.api'
import ProjectLanguagePanel from '@/features/voice/components/ProjectLanguagePanel.vue'
import ProjectPausePanel from '@/features/voice/components/ProjectPausePanel.vue'
import ProjectReadAloudPanel from '@/features/voice/components/ProjectReadAloudPanel.vue'
import type { ProjectId } from '@/model/branded'

defineProps<{ projectId: ProjectId; projectName: string }>()

const canDictate = nativeVoice() !== null
const canSpeak = nativeSpeech() !== null
</script>

<template>
  <div class="@container grid max-w-[66rem] content-start gap-4" data-testid="project-voice-settings">
    <p class="text-small text-text-muted">
      <strong class="font-semibold text-text">Default</strong> follows
      <RouterLink class="focus-ring rounded-key text-text underline underline-offset-2" to="/settings/talk">Settings → Talk and dictation</RouterLink>.
      What you pick here wins in {{ projectName }}, on this Mac.
    </p>
    <ProjectLanguagePanel :project-id="projectId" :can-dictate="canDictate" />
    <ProjectPausePanel v-if="canDictate" :project-id="projectId" />
    <ProjectReadAloudPanel v-if="canSpeak" :project-id="projectId" />
  </div>
</template>
