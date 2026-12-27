<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppSelect, { type SelectOption } from '@/components/ui/AppSelect.vue'
import DictationLevel from '@/features/voice/components/DictationLevel.vue'
import type { SpeakerVoice, VoiceQuality } from '@/features/voice/model/speech'

const QUALITY_LABEL: Readonly<Record<VoiceQuality, string>> = { premium: 'Premium', enhanced: 'Enhanced', basic: 'Basic' }

const props = defineProps<{
  id: string
  voices: readonly SpeakerVoice[] | null
  isPlaying: boolean
  failure: string
  disabled: boolean
  defaultLabel?: string
}>()
const emit = defineEmits<{ toggleSample: [] }>()
const voiceId = defineModel<string>({ required: true })

const listed = computed(() =>
  (props.voices ?? []).map(({ id, name, quality }) => ({ value: id, label: name, group: QUALITY_LABEL[quality] }))
)
const options = computed<readonly SelectOption[]>(() =>
  props.defaultLabel && listed.value.length ? [{ value: 'default', label: props.defaultLabel }, ...listed.value] : listed.value
)
const quality = computed(() => listed.value.find(({ value }) => value === voiceId.value)?.group)
const hasNoVoice = computed(() => props.voices?.length === 0)

function showSavedVoice(event: Event): void {
  (event.target as HTMLSelectElement).value = voiceId.value
}
</script>

<template>
  <div class="min-w-0">
    <div class="flex flex-wrap justify-end gap-2 @max-[44rem]:justify-start">
      <AppSelect
        :id="id"
        v-model="voiceId"
        class="w-68"
        :options="options"
        :placeholder="hasNoVoice ? 'No voice in this language' : undefined"
        :disabled="disabled || hasNoVoice"
        @change="showSavedVoice"
      >
        <template #trailing>
          <span class="text-small text-text-subtle" data-testid="voice-quality">{{ quality }}</span>
        </template>
      </AppSelect>
      <AppButton class="pl-3" :disabled="disabled || hasNoVoice" data-testid="voice-sample" @click="emit('toggleSample')">
        <span class="grid *:col-start-1 *:row-start-1">
          <span class="inline-flex items-center gap-2" :class="{ invisible: isPlaying }">
            <svg class="size-3 shrink-0" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
              <path d="M3 1.9v8.2a.5.5 0 0 0 .77.42l6.3-4.1a.5.5 0 0 0 0-.84l-6.3-4.1A.5.5 0 0 0 3 1.9Z" />
            </svg>
            Play a sample
          </span>
          <span class="inline-flex items-center gap-2" :class="{ invisible: !isPlaying }">
            <DictationLevel :level="isPlaying ? 'live' : 'still'" />
            Stop
          </span>
        </span>
      </AppButton>
    </div>
    <p v-if="failure" class="mt-2 w-0 min-w-full text-small text-danger" role="alert" data-testid="voice-failure">{{ failure }}</p>
  </div>
</template>
