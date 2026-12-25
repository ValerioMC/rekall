<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import ProjectInitial from './ProjectInitial.vue'
import AppButton from '@/components/ui/AppButton.vue'
import type { PrincipleOutcome, SavedPrinciple } from '@/features/principles/lib/principle-outcome'
import type { PrincipleSet } from '@/features/principles/model/principles'
import type { ProjectId } from '@/model/branded'

interface ReachWords {
  readonly headline: string
  readonly detail: string
}

const props = defineProps<{
  outcome: PrincipleOutcome
  earlier: readonly SavedPrinciple[]
  projectId: ProjectId
  projectTitle: string
  following: boolean
  primary: boolean
}>()

const emit = defineEmits<{ open: [saved: SavedPrinciple]; follow: [set: PrincipleSet] }>()

function principles(count: number): string {
  return count === 1 ? '1 principle' : `${count} principles`
}

const place = computed(() => (props.outcome.set ? `in ${props.outcome.set.name}` : `as ${props.projectTitle}’s own`))
const verb = computed(() => (props.outcome.saved.rewritten ? 'Rewritten' : 'Saved'))
const receivers = computed(() => props.outcome.receivers)
const appliesPath = computed(() => `/projects/${props.projectId}/principles`)

const offer = computed<ReachWords | null>(() => {
  const { set, reach } = props.outcome
  if (!set || reach.kind !== 'unfollowed') return null
  const total = set.principles.length
  return {
    headline: reach.picks ? `${props.projectTitle} takes only some of ${set.name}` : `${props.projectTitle} does not follow ${set.name}`,
    detail: `Follow takes ${set.name} whole: its ${principles(total)}, and any added later.`
  }
})

const settled = computed<ReachWords | null>(() => {
  const { set, reach, saved } = props.outcome
  if (reach.kind === 'own') return { headline: `Only ${props.projectTitle} receives it`, detail: 'From its next session.' }
  if (reach.kind === 'left-out') return { headline: `${props.projectTitle} leaves this one out`, detail: `It follows the rest of ${set?.name}.` }
  if (reach.kind !== 'followed' || saved.rewritten) return null
  const whole = reach.count === set?.principles.length ? ' whole' : ''
  return { headline: `${props.projectTitle} follows ${set?.name}${whole}`, detail: `Its next session receives ${principles(reach.count)} from it.` }
})
</script>

<template>
  <div class="outcome mb-2.5 overflow-hidden rounded-card border border-safe/40 bg-surface" role="status" data-testid="principle-outcome">
    <div class="flex items-center gap-2.5 bg-safe-soft py-2.5 pl-3 pr-2.5">
      <svg class="size-3.5 shrink-0 text-safe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      </svg>
      <p class="min-w-0 flex-1">
        <span class="block text-small text-text-muted">{{ verb }} {{ place }}, under {{ outcome.saved.topic }}</span>
        <strong class="block font-semibold text-text">{{ outcome.saved.title }}</strong>
      </p>
      <AppButton variant="quiet" size="sm" data-testid="outcome-open" @click="emit('open', outcome.saved)">Open</AppButton>
    </div>

    <div v-if="receivers.length > 0" class="reach" data-testid="outcome-receivers">
      <p class="min-w-0 flex-[1_1_220px]">
        <strong class="block font-semibold text-text">
          {{ receivers.length === 1 ? '1 project receives' : `${receivers.length} projects receive` }} the new text
        </strong>
        <span class="text-small">From {{ receivers.length === 1 ? 'its' : 'their' }} next session.</span>
      </p>
      <span class="flex flex-wrap gap-x-3 gap-y-1 text-small">
        <ProjectInitial v-for="receiver in receivers" :key="receiver.projectId" :title="receiver.projectTitle" />
      </span>
    </div>

    <div v-if="offer && outcome.set" class="reach" data-testid="outcome-offer">
      <p class="min-w-0 flex-[1_1_220px]">
        <strong class="block font-semibold text-text">{{ offer.headline }}</strong>
        <span class="text-small">{{ offer.detail }}</span>
      </p>
      <AppButton :variant="primary ? 'primary' : 'secondary'" size="sm" :loading="following" data-testid="outcome-follow" @click="emit('follow', outcome.set)">
        Follow
      </AppButton>
    </div>

    <div v-if="settled" class="reach" data-testid="outcome-reach">
      <p class="min-w-0 flex-[1_1_220px]">
        <strong class="block font-semibold text-text">{{ settled.headline }}</strong>
        <span class="text-small">
          {{ settled.detail }}
          <RouterLink :to="appliesPath" class="focus-ring rounded-key text-text underline underline-offset-2">See what applies</RouterLink>
        </span>
      </p>
    </div>

    <ul v-if="earlier.length > 0" class="max-h-24 overflow-y-auto border-t border-border py-1.5" aria-label="Saved earlier in this discussion" data-testid="outcome-earlier">
      <li v-for="saved in earlier" :key="saved.id">
        <button type="button" class="focus-ring-inset flex w-full cursor-pointer gap-2 px-3 py-1 text-left text-small hover:text-text" @click="emit('open', saved)">
          <span class="shrink-0 text-text-subtle">{{ saved.rewritten ? 'Rewritten' : 'Saved' }}</span>
          <span class="min-w-0 truncate">{{ saved.title }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.reach {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  padding: 10px 10px 11px 12px;
  border-top: 1px solid var(--color-border);
}

:root:not([data-motion='reduced']) .outcome {
  animation: land var(--motion-slow) var(--ease-enter) both;
}

@keyframes land {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
}
</style>
