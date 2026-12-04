<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAnchoredMenu } from '@/composables/useAnchoredMenu'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { useSessionProviderOptions } from '@/features/claude/composables/useSessionProviderOptions'
import { SESSION_PROVIDER_LABEL, type SessionProvider } from '@/features/claude/model/session-provider'

/**
 * The provider a session runs on, at the right edge of its header. A session that has not started
 * opens a menu of providers; once a step of it has run the provider is a fixed fact with a lock.
 * A session that stores no provider shows the one it would open on, with a dashed edge, and
 * choosing any provider, that one included, stores it. Width is read from the `plan` container:
 * narrow keeps the mark and the caret.
 */
const props = defineProps<{
  provider: SessionProvider
  /** The provider is stored on the session; false means it is the one the session would open on. */
  pinned: boolean
  sessionNumber: number
  started: boolean
  /** The provider of the session above, which the menu says this one keeps the launch choices of. */
  before: SessionProvider | null
}>()

const emit = defineEmits<{
  choose: [provider: SessionProvider]
  'menu-open': [open: boolean]
}>()

const trigger = ref<HTMLButtonElement | null>(null)
const { open, menu, placement, show, toggle, close, handleKeydown } = useAnchoredMenu(() => trigger.value, 252)
const { options } = useSessionProviderOptions()

const label = computed(() => SESSION_PROVIDER_LABEL[props.provider])
const providers = computed(options)
const needsSetup = computed(() => providers.value.some((option) => option.unavailable))
const launchRule = computed(() => {
  if (!props.pinned) return 'Not chosen: it opens on the provider running at that moment. Choose one to fix it.'
  if (!props.before) return 'Starts with the model, effort and permissions you launch it with.'
  if (props.before === props.provider) {
    return `Same provider as Session ${props.sessionNumber - 1}: it keeps that session’s model, effort and permissions.`
  }
  return `Opens on ${label.value}’s default model and effort, with the permissions of Session ${props.sessionNumber - 1}.`
})

function choose(candidate: SessionProvider, unavailable: string | null): void {
  if (unavailable) return
  close(true)
  if (candidate !== props.provider || !props.pinned) emit('choose', candidate)
}

watch(open, (isOpen) => emit('menu-open', isOpen))
</script>

<template>
  <span class="group/provider relative inline-flex">
    <template v-if="started">
      <span
        class="inline-flex h-6 cursor-default items-center gap-1.5 rounded-key px-1 text-small font-medium text-text-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        role="img"
        tabindex="0"
        :aria-label="`Session ${sessionNumber} runs in ${label}. It has started, so the provider is fixed.`"
        data-testid="session-provider-locked"
      >
        <SessionProviderMark :provider="provider" />
        <span class="@max-[400px]/plan:hidden">{{ label }}</span>
        <svg class="size-3" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <rect x="2.5" y="5.5" width="7" height="5" rx="1" stroke="currentColor" stroke-width="1.2" />
          <path d="M4 5.5V4a2 2 0 014 0v1.5" stroke="currentColor" stroke-width="1.2" />
        </svg>
      </span>
      <span
        class="pointer-events-none absolute top-[calc(100%+6px)] right-0 z-20 w-58 rounded-key border border-border-strong bg-surface-raised px-2.5 py-1.5 text-caption leading-snug text-text-muted opacity-0 shadow-lift transition-opacity duration-(--motion-quick) group-focus-within/provider:opacity-100 group-hover/provider:opacity-100 group-hover/provider:delay-300"
        role="tooltip"
      >
        Started in {{ label }}. A session keeps its provider once one of its steps has run.
      </span>
    </template>

    <template v-else>
      <button
        ref="trigger"
        type="button"
        class="focus-ring inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-key border py-0 pr-1.5 pl-[7px] text-small font-medium whitespace-nowrap transition-colors duration-(--motion-quick) @max-[400px]/plan:gap-[5px] @max-[400px]/plan:pr-[5px] @max-[400px]/plan:pl-1.5"
        :class="[
          open ? 'border-border-field bg-surface-raised text-text' : 'border-border bg-surface text-text-muted hover:border-border-strong hover:bg-surface-raised hover:text-text',
          !pinned && 'border-dashed'
        ]"
        aria-haspopup="menu"
        :aria-expanded="open"
        :aria-label="`Session ${sessionNumber} provider: ${label}${pinned ? '' : ' (not chosen)'}. Change`"
        data-testid="session-provider"
        @click="toggle"
        @keydown.down.prevent="show"
        @keydown.up.prevent="show"
      >
        <Transition name="settle">
          <SessionProviderMark :key="provider" :provider="provider" />
        </Transition>
        <span class="@max-[400px]/plan:hidden">{{ label }}</span>
        <svg
          class="size-2.5 text-text-subtle transition-transform duration-(--motion-move) ease-out"
          :class="open && 'rotate-180'"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>

      <Teleport to="body">
        <Transition name="popover" @before-leave="(element) => element.setAttribute('inert', '')">
          <div
            v-if="open"
            ref="menu"
            role="menu"
            :aria-label="`Provider for Session ${sessionNumber}`"
            class="fixed z-(--z-popover) overflow-y-auto rounded-card border border-border-strong bg-surface-raised p-1 shadow-lift"
            :style="placement"
            data-anchored-menu
            data-testid="session-provider-menu"
            @keydown="handleKeydown"
          >
            <p class="px-2.5 pt-1.5 pb-1 text-caption text-text-muted">Run Session {{ sessionNumber }} in</p>
            <button
              v-for="option in providers"
              :key="option.provider"
              type="button"
              role="menuitemradio"
              tabindex="-1"
              class="focus-ring grid min-h-9 w-full grid-cols-[16px_minmax(0,1fr)_12px] items-center gap-x-2.5 rounded-control px-2.5 py-1 text-left text-small font-medium transition-colors duration-(--motion-quick) hover:bg-surface"
              :class="[option.provider === provider && 'bg-surface', option.unavailable ? 'cursor-default text-text-muted' : 'cursor-pointer text-text']"
              :aria-checked="option.provider === provider"
              :aria-disabled="Boolean(option.unavailable)"
              :data-menu-initial="option.provider === provider ? '' : undefined"
              :data-provider-option="option.provider"
              @click="choose(option.provider, option.unavailable)"
            >
              <SessionProviderMark :provider="option.provider" :size="16" :class="option.unavailable && 'opacity-45'" />
              <span>
                {{ SESSION_PROVIDER_LABEL[option.provider] }}
                <span v-if="option.unavailable" class="block text-caption font-normal leading-tight text-text-subtle">CLI is not installed</span>
              </span>
              <svg v-if="option.provider === provider" class="size-3 text-text" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M2.5 6.3l2.4 2.4 4.6-5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
            <template v-if="needsSetup">
              <div role="separator" class="mx-1 my-1 h-px bg-border" />
              <RouterLink
                to="/settings/sessions"
                role="menuitem"
                tabindex="-1"
                class="focus-ring block rounded-control px-2.5 py-2 text-small text-text-muted hover:bg-surface hover:text-text"
                @click="close(false)"
              >
                Agent setup in Settings
              </RouterLink>
            </template>
            <div role="separator" class="mx-1 my-1 h-px bg-border" />
            <p class="px-2.5 py-1.5 text-caption leading-snug text-text-muted" data-testid="session-provider-rule">{{ launchRule }}</p>
          </div>
        </Transition>
      </Teleport>
    </template>
  </span>
</template>

<style scoped>
.settle-leave-active {
  display: none;
}

@media (prefers-reduced-motion: no-preference) {
  :root:not([data-motion='reduced']) .settle-enter-active {
    transition:
      transform var(--motion-move) cubic-bezier(0.16, 1, 0.3, 1),
      opacity var(--motion-quick) ease-out;
  }

  :root:not([data-motion='reduced']) .settle-enter-from {
    opacity: 0.4;
    transform: scale(0.7);
  }
}
</style>
