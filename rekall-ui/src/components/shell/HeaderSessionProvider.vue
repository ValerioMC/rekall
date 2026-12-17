<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { preferredProvider, setPreferredProvider } from '@/common/config/session-launch'
import { useAnchoredMenu } from '@/composables/useAnchoredMenu'
import LaunchEffortScale from '@/features/claude/components/LaunchEffortScale.vue'
import LaunchModelList from '@/features/claude/components/LaunchModelList.vue'
import SessionProviderMark from '@/features/claude/components/SessionProviderMark.vue'
import { useLaunchModelChoices } from '@/features/claude/composables/useLaunchModelChoices'
import { useSessionProviderOptions } from '@/features/claude/composables/useSessionProviderOptions'
import { SESSION_PROVIDER_LABEL, type SessionProvider } from '@/features/claude/model/session-provider'

/**
 * The keycap that says what the next session starts on: provider, model and effort. Its menu
 * changes all three, and every change is the saved default Settings shows too. The legend folds
 * away when the header runs out of room.
 */
const PROVIDER_TINT: Readonly<Record<SessionProvider, string>> = {
  CLAUDE: '[--provider-tint:var(--color-brand-claude)]',
  CODEX: '[--provider-tint:var(--color-text)]',
  ANTIGRAVITY: '[--provider-tint:var(--color-brand-antigravity)]'
}

const MENU_WIDTH = 320
const SAVED_NOTICE_MS = 1400

const trigger = ref<HTMLButtonElement | null>(null)
const { open, menu, placement, show, toggle, close, handleKeydown } = useAnchoredMenu(() => trigger.value, MENU_WIDTH)
const { options, missing } = useSessionProviderOptions()
const launches = useLaunchModelChoices()
const provider = computed(preferredProvider)
const launch = computed(() => launches[provider.value])
const label = computed(() => SESSION_PROVIDER_LABEL[provider.value])
const unavailable = computed(() => missing(provider.value))
const providers = computed(options)
const needsSetup = computed(() => providers.value.some((option) => option.unavailable))
const keyLabel = computed(
  () =>
    `Session provider · ${label.value}${unavailable.value ? ' unavailable' : ''} · ${launch.value.modelName.value} · ${launch.value.effortName.value}`
)

const tooltip = computed(() => unavailable.value ?? `${label.value} · ${launch.value.modelName.value} · ${launch.value.effortName.value}`)

const justSaved = ref(false)
let savedNotice: ReturnType<typeof setTimeout> | undefined

function confirmSaved(): void {
  justSaved.value = true
  clearTimeout(savedNotice)
  savedNotice = setTimeout(() => (justSaved.value = false), SAVED_NOTICE_MS)
}

onUnmounted(() => clearTimeout(savedNotice))

async function openMenu(opening: () => Promise<void>): Promise<void> {
  const wasOpen = open.value
  await opening()
  if (!wasOpen && open.value) void readModels(provider.value)
}

async function readModels(candidate: SessionProvider): Promise<void> {
  if (missing(candidate)) return
  await launches[candidate].loadModels()
}

function chooseProvider(candidate: SessionProvider): void {
  if (missing(candidate) || candidate === provider.value) return
  setPreferredProvider(candidate)
  confirmSaved()
  void readModels(candidate)
}

function chooseModel(value: string): void {
  launch.value.chooseModel(value)
  confirmSaved()
}

function chooseEffort(value: string): void {
  launch.value.chooseEffort(value)
  confirmSaved()
}
</script>

<template>
  <button
    ref="trigger"
    type="button"
    class="provider-keycap focus-ring shrink-0 cursor-pointer"
    :class="[PROVIDER_TINT[provider], unavailable && '[--provider-edge:var(--color-warn)]']"
    :aria-label="keyLabel"
    :title="tooltip"
    aria-haspopup="menu"
    :aria-expanded="open"
    data-testid="header-session-provider"
    @click="openMenu(toggle)"
    @keydown.down.prevent="openMenu(show)"
    @keydown.up.prevent="openMenu(show)"
  >
    <Transition name="provider-mark">
      <SessionProviderMark :key="provider" :provider="provider" :size="18" />
    </Transition>
    <Transition name="provider-mark">
      <span
        :key="`${provider}:${launch.model.value}:${launch.effort.value}`"
        class="provider-legend grid min-w-0 text-left leading-tight"
        aria-hidden="true"
        data-testid="header-session-legend"
      >
        <span class="max-w-32 truncate text-small font-medium text-text">{{ launch.modelName.value }}</span>
        <span class="truncate text-micro text-text-muted">{{ launch.effortName.value }}</span>
      </span>
    </Transition>
  </button>

  <Teleport to="body">
    <Transition name="popover" @before-leave="(element) => element.setAttribute('inert', '')">
      <div
        v-if="open"
        ref="menu"
        role="menu"
        aria-label="Next session"
        class="fixed z-(--z-popover) overflow-y-auto rounded-card border border-border-strong bg-surface-raised p-1.5 shadow-lift"
        :style="placement"
        data-anchored-menu
        data-testid="header-session-menu"
        @keydown="handleKeydown"
      >
        <p class="px-2 pt-2 pb-1.5 text-caption text-text-muted">Next session starts on</p>
        <div role="group" aria-label="Provider" class="grid grid-cols-3 gap-1 px-0.5">
          <button
            v-for="option in providers"
            :key="option.provider"
            type="button"
            role="menuitemradio"
            tabindex="-1"
            class="focus-ring-inset grid min-h-13.5 content-center justify-items-center gap-1.25 rounded-control border px-1 py-1.5 text-center text-caption font-medium transition-colors duration-(--motion-quick)"
            :class="[
              PROVIDER_TINT[option.provider],
              option.provider === provider
                ? 'border-[color-mix(in_srgb,var(--provider-tint)_60%,transparent)] bg-[color-mix(in_srgb,var(--provider-tint)_16%,var(--color-surface))] text-text'
                : option.unavailable
                  ? 'cursor-default border-dashed border-border text-text-subtle'
                  : 'cursor-pointer border-border bg-surface text-text-muted hover:border-border-strong hover:bg-surface-hover hover:text-text'
            ]"
            :aria-checked="option.provider === provider"
            :aria-disabled="Boolean(option.unavailable)"
            :data-menu-initial="option.provider === provider ? '' : undefined"
            :data-provider-option="option.provider"
            @click="chooseProvider(option.provider)"
          >
            <SessionProviderMark :provider="option.provider" :size="18" :class="option.unavailable && 'opacity-45'" />
            <span>
              {{ SESSION_PROVIDER_LABEL[option.provider] }}
              <span v-if="option.unavailable" class="block text-micro leading-none font-normal text-text-subtle">Not installed</span>
            </span>
          </button>
        </div>
        <RouterLink
          v-if="needsSetup"
          to="/settings/sessions"
          role="menuitem"
          tabindex="-1"
          class="focus-ring-inset mx-0.5 mt-1.5 inline-flex h-6.5 items-center gap-1 rounded-key px-1.5 text-caption text-text-muted hover:bg-surface hover:text-text"
          @click="close(false)"
        >
          Agent setup in Settings
        </RouterLink>

        <div role="separator" class="mx-0.5 my-1.5 h-px bg-border" />
        <LaunchModelList
          :options="launch.models.value"
          :selected="launch.model.value"
          :problem="launch.listProblem.value"
          :reading="launch.reading.value"
          @choose="chooseModel"
          @retry="readModels(provider)"
        />

        <div role="separator" class="mx-0.5 my-1.5 h-px bg-border" />
        <LaunchEffortScale :scale="launch.effortScale.value" :selected="launch.effort.value" @choose="chooseEffort" />

        <div role="separator" class="mx-0.5 my-1.5 h-px bg-border" />
        <div class="flex items-center justify-between gap-2.5 px-2 pt-1 pb-0.5">
          <span class="inline-flex items-center gap-1.5 text-caption" :class="justSaved ? 'text-text' : 'text-text-subtle'" data-testid="header-session-saved">
            <svg
              class="size-3 text-safe transition-opacity duration-(--motion-quick)"
              :class="justSaved ? 'opacity-100' : 'opacity-0'"
              viewBox="0 0 12 12"
              fill="none"
              aria-hidden="true"
            >
              <path d="m2.5 6.2 2.3 2.3L9.5 3.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            Saved for every new session
          </span>
          <RouterLink
            to="/settings/sessions"
            role="menuitem"
            tabindex="-1"
            class="focus-ring-inset inline-flex h-6.5 items-center gap-1 rounded-key px-1.5 text-caption whitespace-nowrap text-text-muted hover:bg-surface hover:text-text"
            data-testid="header-session-settings"
            @click="close(false)"
          >
            Settings
            <svg class="size-2.5" viewBox="0 0 10 10" fill="none" aria-hidden="true">
              <path d="M2 5h6M5.5 2.5 8 5 5.5 7.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </RouterLink>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.provider-mark-leave-active {
  display: none;
}

:root:not([data-motion='reduced']) .provider-mark-enter-active {
  transition:
    transform var(--motion-move) var(--ease-enter),
    opacity var(--motion-quick) ease-out;
}

:root:not([data-motion='reduced']) .provider-mark-enter-from {
  opacity: 0.65;
  transform: translateY(3px) scale(0.9);
}
</style>
