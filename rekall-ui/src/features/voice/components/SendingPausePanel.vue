<script setup lang="ts">
import AppSwitch from '@/components/ui/AppSwitch.vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import FormRow from '@/components/ui/FormRow.vue'
import PauseRuler from '@/features/voice/components/PauseRuler.vue'
import { useVoiceChoice } from '@/features/voice/composables/useVoiceChoice'
import { isAutoSendOn, readSendingPause, saveAutoSend, saveSendingPause } from '@/features/voice/lib/voice-storage'

const autoSend = useVoiceChoice(isAutoSendOn, saveAutoSend)
const pause = useVoiceChoice(readSendingPause, saveSendingPause)
</script>

<template>
  <FormPanel title="When you stop speaking" aria-label="When you stop speaking" class="@container" data-testid="sending-pause-panel">
    <FormRow
      label="Send by itself after a pause"
      hint="Talk sends what you said without a key. Speak again and the pause starts over."
    >
      <AppSwitch v-model="autoSend" label="Send by itself after a pause" />
    </FormRow>
    <FormRow
      label="Pause before sending"
      hint="Counted from your last word. Shorter is quicker, longer leaves you time to think."
      :disabled="!autoSend"
      stacks-when-narrow
    >
      <PauseRuler v-model="pause" :disabled="!autoSend" />
    </FormRow>
  </FormPanel>
</template>
