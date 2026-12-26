<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import { fillTiming, type PauseFill } from '@/features/talk/lib/pause-fill'
import type { TurnPhase } from '@/features/talk/lib/turn'

const props = defineProps<{
  phase: TurnPhase | null
  fill: PauseFill | null
  reading: boolean
  canSend: boolean
  sending: boolean
  failed: boolean
  pointing: boolean
  shortcut: string
}>()

const emit = defineEmits<{ press: [] }>()

const sendsByItself = computed(() => props.phase !== null)
const isLeaving = computed(() => props.sending && !props.reading)
const isGold = computed(() => !props.reading && !props.pointing && (!sendsByItself.value || props.phase === 'held'))
const label = computed(() => {
  if (props.reading) return 'Cut in'
  return props.failed ? 'Send again' : 'Send'
})
const timing = computed(() => (props.fill && !props.reading ? fillTiming(props.fill, Date.now()) : null))
const hint = computed(() => {
  if (props.reading) return 'Stop the voice and speak'
  if (!props.canSend) return undefined
  if (props.phase === 'speaking') return 'Send now, without waiting for the pause'
  return props.fill ? 'Send now' : undefined
})
</script>

<template>
  <AppButton
    class="turn-key ml-auto font-semibold"
    :class="{ 'is-leaving': isLeaving && sendsByItself }"
    :variant="isGold ? 'primary' : 'secondary'"
    :disabled="!reading && !canSend"
    :loading="isLeaving && !sendsByItself"
    :aria-busy="isLeaving || undefined"
    :title="hint"
    :data-testid="reading ? 'talk-cut-in' : 'talk-send'"
    @click="emit('press')"
  >
    {{ label }} <kbd class="text-caption tracking-wider">{{ shortcut }}</kbd>
    <span v-if="fill && timing" :key="fill.startedAt" class="send-fill key-gold" :style="timing" aria-hidden="true" data-testid="talk-send-fill">
      {{ label }} <kbd class="text-caption tracking-wider">{{ shortcut }}</kbd>
    </span>
  </AppButton>
</template>

<style scoped>
.turn-key {
  position: relative;
  min-width: 6.625rem;
  overflow: hidden;
}

.turn-key.is-leaving {
  transform: translateY(1px);
}

.send-fill {
  position: absolute;
  inset: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: inherit;
  pointer-events: none;
  animation: send-fill linear both;
}

@keyframes send-fill {
  from {
    clip-path: inset(0 100% 0 0);
  }

  to {
    clip-path: inset(0);
  }
}
</style>
