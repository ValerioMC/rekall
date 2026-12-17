<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAnchoredMenu } from '@/composables/useAnchoredMenu'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { useSessionProviderOptions } from '@/features/claude/composables/useSessionProviderOptions'
import { SESSION_PROVIDER_LABEL, type SessionProvider } from '@/features/claude/model/session-provider'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { queueSessionState } from '@/features/queue/model/queue-launch'
import type { RunMenuAction } from '@/features/claude/model/runMenu'
import type { TaskId } from '@/model/branded'

/**
 * The narrow key joined to the right of Run here. A separator splits its menu's groups: ways to run
 * the work, then ways to prepare it, all with `provider`.
 */
const props = defineProps<{
  taskId: TaskId
  provider: SessionProvider
  /** The top bar's provider, given when the plan decided `provider` and the two differ. */
  topBarProvider?: SessionProvider | null
  keyClass: string
  busy: boolean
  groups: readonly (readonly RunMenuAction[])[]
}>()

const emit = defineEmits<{ choose: [action: RunMenuAction] }>()

const MENU_WIDTH = 232

const ENTRIES: Record<RunMenuAction, { label: string; testid: string; icon: string }> = {
  RUN_IN_QUEUE: { label: 'Run in queue', testid: 'run-in-queue', icon: 'M2 4h12M2 8h5m-5 4h5m3-5 4 3-4 3Z' },
  DISCUSS: { label: 'Discuss', testid: 'discuss', icon: 'M4.5 3h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H8l-3.5 2.5V11a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z' },
  PLAN: { label: 'Plan here', testid: 'plan-here', icon: 'm2 4.5 1.5 1.5L6 3.5m2.5 1.5H14M2 10l1.5 1.5L6 9m2.5 1.5H14' },
  REPLAN: { label: 'Replan', testid: 'replan', icon: 'M13 8a5 5 0 1 1-1.6-3.7m1.6-1.5v2.7h-2.7' }
}

const arrow = ref<HTMLButtonElement | null>(null)
const terminals = useTerminalStore()
const { missing } = useSessionProviderOptions()
const unavailable = computed(() => missing(props.provider))
const queueSubline = computed(() => {
  const state = queueSessionState(terminals.terminalForTask(props.taskId))
  if (state.kind === 'planning') return { text: `Closes the live ${state.label} planning session.`, handoff: true }
  if (state.kind === 'blocked') return { text: state.message, handoff: false }
  return null
})
const menuLabel = computed(() => `More ways to run with ${SESSION_PROVIDER_LABEL[props.provider]}`)

const { open, menu, placement, toggle, close, handleKeydown } = useAnchoredMenu(() => arrow.value, MENU_WIDTH)

function isDisabled(action: RunMenuAction): boolean {
  return action !== 'RUN_IN_QUEUE' && unavailable.value !== null
}

function choose(action: RunMenuAction): void {
  if (props.busy || isDisabled(action)) return
  close(true)
  emit('choose', action)
}
</script>

<template>
  <button
    ref="arrow"
    type="button"
    class="focus-ring relative inline-flex h-7 shrink-0 items-center justify-center rounded-key rounded-l-none px-1.5"
    :class="[keyClass, busy && 'cursor-default']"
    aria-haspopup="menu"
    :aria-expanded="open"
    :aria-disabled="busy"
    aria-label="More ways to run"
    title="More ways to run"
    data-testid="run-menu-arrow"
    @click="busy ? undefined : toggle()"
  >
    <svg
      class="size-3.5 transition-transform"
      :class="open ? 'rotate-180' : ''"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="m4 6 4 4 4-4"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </button>

  <Teleport to="body">
    <Transition name="popover" @before-leave="(element) => element.setAttribute('inert', '')">
      <div
        v-if="open"
        ref="menu"
        role="menu"
        :aria-label="menuLabel"
        class="fixed z-(--z-popover) overflow-y-auto rounded-card border border-border-strong bg-surface-raised p-1 shadow-lift"
        :style="placement"
        data-anchored-menu
        data-testid="run-menu"
        @keydown="handleKeydown"
      >
        <p class="flex items-center gap-2.5 px-2.5 pt-1.5 pb-1 text-caption text-text-muted" data-testid="run-menu-provider">
          <span class="grid size-4 shrink-0 place-items-center">
            <SessionProviderMark :provider="provider" :size="12" />
          </span>
          With {{ SESSION_PROVIDER_LABEL[provider] }}
        </p>
        <p v-if="topBarProvider" class="px-2.5 pb-1 text-caption leading-snug text-text-subtle" data-testid="run-menu-top-bar">
          The plan sets the next session to {{ SESSION_PROVIDER_LABEL[provider] }}. The top bar says {{ SESSION_PROVIDER_LABEL[topBarProvider] }}.
        </p>
        <template v-if="unavailable">
          <p class="px-2.5 pb-1 text-caption leading-snug text-text-muted">{{ unavailable }}</p>
          <RouterLink
            to="/settings/sessions"
            role="menuitem"
            tabindex="-1"
            class="focus-ring block rounded-control px-2.5 py-2 text-small text-text-muted hover:bg-surface hover:text-text"
          >
            Agent setup in Settings
          </RouterLink>
        </template>
        <template v-for="(group, index) in groups" :key="index">
          <div v-if="index > 0" class="mx-1 my-1 h-px bg-border" role="separator" />
          <button
            v-for="action in group"
            :key="action"
            type="button"
            role="menuitem"
            tabindex="-1"
            class="focus-ring flex w-full items-start gap-2.5 rounded-control px-2.5 py-2 text-left transition-colors hover:bg-surface"
            :class="isDisabled(action) ? 'cursor-default' : 'cursor-pointer'"
            :aria-disabled="isDisabled(action) || undefined"
            :data-testid="ENTRIES[action].testid"
            @click="choose(action)"
          >
            <svg class="mt-0.5 size-4 shrink-0 text-text-subtle" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path :d="ENTRIES[action].icon" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <span class="min-w-0 text-small font-medium leading-5" :class="isDisabled(action) ? 'text-text-muted' : 'text-text'">
              {{ ENTRIES[action].label }}
              <span
                v-if="action === 'RUN_IN_QUEUE' && queueSubline"
                class="mt-0.5 block text-caption font-normal leading-snug"
                :class="queueSubline.handoff ? 'text-session-strong' : 'text-text-muted'"
                data-testid="run-in-queue-subline"
              >
                {{ queueSubline.text }}
              </span>
            </span>
          </button>
        </template>
      </div>
    </Transition>
  </Teleport>
</template>
