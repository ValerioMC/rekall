<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import SegmentedControl, { type SegmentOption } from '@/components/ui/SegmentedControl.vue'
import { isDeveloperProfileConfigured } from '@/features/settings/model/developer-profile'
import { useDeveloperProfileStore } from '@/features/settings/store/developerProfile.store'
import { useStepEditor, type StepAudience } from '@/features/steps/composables/useStepEditor'
import { useToastStore } from '@/stores/toast.store'

/**
 * Which of a step's two texts is open: the guide written for you, or the brief the working session
 * receives. It says who reads the open one, and points to the developer profile the guide is pitched to.
 */
const editor = useStepEditor()
const profileStore = useDeveloperProfileStore()
const { profile } = storeToRefs(profileStore)
const toast = useToastStore()

const OPTIONS: readonly SegmentOption<StepAudience>[] = [
  { value: 'developer', label: 'For you' },
  { value: 'session', label: 'For session' }
]

const CAPTION: Readonly<Record<StepAudience, string>> = {
  developer: 'Written for your review. Never sent to the working session.',
  session: 'Sent to the working session while this step is open.'
}

const offersProfile = computed<boolean>(
  () => editor.audience.value === 'developer' && profileStore.loaded && !isDeveloperProfileConfigured(profile.value)
)

onMounted(() => void profileStore.ensureLoaded().catch(toast.notifyError))
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-testid="step-audience">
    <SegmentedControl v-model="editor.audience.value" :options="OPTIONS" label="Who the text is for" size="sm" />
    <p class="text-caption text-text-subtle" data-testid="step-audience-caption">{{ CAPTION[editor.audience.value] }}</p>
    <RouterLink
      v-if="offersProfile"
      to="/settings/profile"
      class="focus-ring ml-auto rounded-key text-caption text-text-muted underline decoration-border underline-offset-3 hover:text-text hover:decoration-text-subtle"
      data-testid="step-audience-profile"
    >
      Set your developer profile
    </RouterLink>
  </div>
</template>
