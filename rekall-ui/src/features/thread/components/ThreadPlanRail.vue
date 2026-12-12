<script setup lang="ts">
import { computed } from 'vue'
import PlanTube from '@/components/ui/PlanTube.vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { SESSION_PROVIDER_LABEL } from '@/features/claude/model/session-provider'
import type { PlanPosition, PlanRailGroup } from '../lib/plan-rail'
import type { TaskId } from '@/model/branded'
import ThreadGlyph from './ThreadGlyph.vue'

/**
 * Where the plan stands beside the thread: the whole plan grouped by session as a rail, or the
 * one line of it that stays when the pane is too narrow for a rail. `waiting` names what waits.
 */
const props = defineProps<{
  variant: 'rail' | 'strip'
  taskId: TaskId
  groups: readonly PlanRailGroup[]
  position: PlanPosition
  waiting: string | null
}>()

const live = computed(() => props.groups.some((group) => group.live))
const STATE_TONE: Readonly<Record<string, string>> = { DONE: 'text-safe', CLAIMED: 'text-session', RUNNING: 'text-session', OPEN: 'text-text-subtle' }

function stepLabel(number: number, title: string, state: string): string {
  return `Step ${number}, ${title}, ${state.toLowerCase()}`
}
</script>

<template>
  <div
    v-if="variant === 'strip'"
    class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface px-4 py-2 text-small text-text-muted"
    data-testid="thread-plan-strip"
  >
    <SessionProviderMark v-if="position.provider" :provider="position.provider" :size="16" />
    <span v-if="position.stepNumber">
      <b class="font-medium text-text">Step {{ position.stepNumber }} of {{ position.total }}</b>
      <template v-if="position.sessionOrdinal"> in session {{ position.sessionOrdinal }}</template>
    </span>
    <PlanTube class="w-[120px]" :done="position.done" :claimed="position.claimed" :total="position.total" :live="live" size="sm" />
    <span v-if="waiting" class="font-medium text-text" data-testid="thread-waiting">{{ waiting }}</span>
  </div>

  <aside v-else class="w-[272px] shrink-0 overflow-y-auto border-l border-border px-5 pt-2 pb-5" aria-label="Plan" data-testid="thread-plan-rail">
    <h4 class="flex items-baseline justify-between pt-3 pb-2 text-small font-semibold">
      Plan
      <small class="text-caption font-normal text-text-subtle">{{ position.done }} of {{ position.total }} accepted</small>
    </h4>
    <PlanTube :done="position.done" :claimed="position.claimed" :total="position.total" :live="live" />
    <section v-for="group in groups" :key="group.ordinal" class="mt-2.5 border-t border-border pt-3 pb-1">
      <p class="flex items-center gap-2 text-small font-medium">
        <SessionProviderMark v-if="group.provider" :provider="group.provider" :size="16" />
        Session {{ group.ordinal }}
        <small class="ml-auto flex items-center gap-1.5 text-caption font-normal text-text-subtle">
          <span v-if="group.live" class="thread-live-dot size-2 rounded-full bg-session" aria-hidden="true" data-testid="thread-live-dot" />
          {{ group.live ? 'live' : (group.provider ? SESSION_PROVIDER_LABEL[group.provider] : '') }}
        </small>
      </p>
      <RouterLink
        v-for="step in group.steps"
        :key="step.id"
        :to="{ name: 'task', params: { id: taskId, tab: 'plan' } }"
        class="focus-ring mt-0.5 flex min-h-8 items-center gap-2 rounded-control px-1.5 text-small text-text-muted transition-colors duration-(--motion-quick) hover:bg-surface hover:text-text"
        :class="step.state === 'RUNNING' && 'bg-surface text-text shadow-[inset_0_0_0_1px_var(--color-border-strong)]'"
        :aria-label="stepLabel(step.number, step.title, step.state)"
        :aria-current="step.state === 'RUNNING' ? 'step' : undefined"
        data-testid="thread-plan-step"
      >
        <span class="w-3 shrink-0 font-mono text-caption text-text-subtle">{{ step.number }}</span>
        <span class="min-w-0 flex-1 truncate">{{ step.title }}</span>
        <ThreadGlyph :name="step.state === 'DONE' ? 'accept' : step.state === 'CLAIMED' ? 'claim' : 'start'" class="size-3.5 shrink-0" :class="STATE_TONE[step.state]" />
      </RouterLink>
    </section>
  </aside>
</template>

<style scoped>
.thread-live-dot {
  animation: thread-live-breathe var(--motion-loop) ease-in-out infinite;
}

@keyframes thread-live-breathe {
  50% {
    opacity: 0.35;
  }
}

:root[data-motion='reduced'] .thread-live-dot {
  animation: none;
}
</style>
