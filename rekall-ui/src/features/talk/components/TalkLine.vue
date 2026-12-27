<script setup lang="ts">
import { computed } from 'vue'
import { motionIsReduced } from '@/common/config/motion'
import { useProjectTitle } from '@/composables/useProjectTitle'
import TalkSpeaker from '@/features/talk/components/TalkSpeaker.vue'
import { placeTitle } from '@/features/talk/lib/place-title'
import type { TurnPhase } from '@/features/talk/lib/turn'
import type { TalkPlace } from '@/features/talk/model/talk'
import { isSetOnProject, talkSettingsPathOf } from '@/features/voice/lib/voice-source'
import { readSendingPause } from '@/features/voice/lib/voice-storage'
import type { ProjectId } from '@/model/branded'

type NextStep = 'none' | 'reading' | 'approval' | 'held' | 'leaving' | 'rule'

const props = defineProps<{
  projectId: ProjectId
  place: TalkPlace
  phase: TurnPhase | null
  reading: boolean
  asksApproval: boolean
  ended: boolean
}>()

const emit = defineEmits<{ wait: [] }>()

const next = computed<NextStep>(() => {
  if (props.reading) return 'reading'
  if (props.phase === null || props.ended) return 'none'
  if (props.asksApproval) return 'approval'
  if (props.phase === 'held') return 'held'
  return props.phase === 'pausing' || props.phase === 'settling' ? 'leaving' : 'rule'
})
const projectName = useProjectTitle(() => props.projectId)
const pause = computed(() => readSendingPause(props.projectId))
const leaving = computed(() => (props.phase === 'pausing' && motionIsReduced() ? `Sends in ${pause.value} s` : 'About to send'))
const rulePath = computed(() => talkSettingsPathOf(['pause'], props.projectId))
const ruleTitle = computed(() =>
  isSetOnProject('pause', props.projectId)
    ? `Pause set in ${projectName.value ?? 'this project'}. Click to change it there`
    : 'Default pause. Click to change it in Settings'
)
</script>

<template>
  <div class="talk-line">
    Now on
    <span class="talk-now grid min-w-0" data-testid="talk-now">
      <Transition name="talk-now">
        <span :key="place.address" class="truncate font-medium text-text">{{ placeTitle(place) }}</span>
      </Transition>
    </span>
    <span class="talk-turn" role="status" data-testid="talk-turn">
      <span v-if="next === 'reading'" class="talk-reads"><TalkSpeaker state="speaking" class="size-3.5" />Reading aloud</span>
      <template v-else-if="next === 'leaving'">
        <span class="text-text">{{ leaving }}</span>
        <button type="button" class="talk-wait key-quiet focus-ring" title="Keep it until you speak again or press Send" data-testid="talk-wait" @click="emit('wait')">Wait</button>
      </template>
      <RouterLink v-else-if="next === 'rule'" class="talk-rule focus-ring" :to="rulePath" :title="ruleTitle" data-testid="talk-rule">Sends {{ pause }} s after you stop</RouterLink>
      <template v-else-if="next === 'held'">Waiting for you</template>
      <template v-else-if="next === 'approval'">Answer the request first</template>
    </span>
  </div>
</template>

<style scoped>
.talk-line {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 1.5rem;
  margin-block: -0.25rem;
  color: var(--color-text-muted);
  font-size: var(--text-caption);
  white-space: nowrap;
}

.talk-now {
  flex: 0 1 auto;
}

.talk-turn {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.talk-reads {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--color-session-strong);
}

.talk-rule {
  border-radius: var(--radius-key);
  color: var(--color-text-subtle);
  text-underline-offset: 0.2em;
}

.talk-rule:hover {
  color: var(--color-text);
  text-decoration: underline;
}

.talk-wait {
  display: inline-flex;
  align-items: center;
  height: 1.5rem;
  padding: 0 9px;
  border-radius: var(--radius-control);
}

.talk-now > * {
  grid-area: 1 / 1;
}

.talk-now-enter-active {
  transition:
    opacity var(--motion-quick) var(--ease-enter),
    transform var(--motion-quick) var(--ease-enter);
}

.talk-now-leave-active {
  transition: opacity var(--motion-press) var(--ease-exit);
}

.talk-now-enter-from {
  opacity: 0;
  transform: translateY(0.25rem);
}

.talk-now-leave-to {
  opacity: 0;
}
</style>
