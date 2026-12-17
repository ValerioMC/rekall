<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import NavAlertCount from '@/components/console/NavAlertCount.vue'
import NavPageIcon from '@/components/console/NavPageIcon.vue'
import { useNavAlerts } from '@/composables/useNavAlerts'
import { NAV_PAGES, activePageIn, alertLabel, alertTone } from '@/model/nav-tab'

/**
 * The header's one navigation: a key that names the page on display and opens one row per page,
 * each saying what the page holds and its count. The key itself wears only the risk count: what
 * waits on the reader is the amber review segment of the status capsule, never shown twice. The
 * sum of both is in its accessible name.
 */
const route = useRoute()
const alerts = useNavAlerts()
const host = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const menu = ref<HTMLElement | null>(null)
const open = ref(false)

const routeName = computed(() => (typeof route.name === 'string' ? route.name : null))
const current = computed(() => activePageIn(NAV_PAGES, routeName.value))
const pending = computed(() => NAV_PAGES.reduce((total, page) => total + alerts(page.alert), 0))
const risks = computed(() =>
  NAV_PAGES.reduce((total, page) => (alertTone(page.alert) === 'danger' ? total + alerts(page.alert) : total), 0)
)
const alertSentences = computed(() =>
  NAV_PAGES.filter((page) => alerts(page.alert) > 0).map((page) => alertLabel(page.alert, alerts(page.alert)))
)
const riskLabel = computed(() => alertLabel('open-vulnerabilities', risks.value))
const keyLabel = computed(() => {
  const page = current.value ? `Screens: ${current.value.label}` : 'Screens'
  return pending.value > 0 ? `${page}, ${pending.value} need attention: ${alertSentences.value.join(', ')}` : page
})

function menuItems(): HTMLElement[] {
  return Array.from(menu.value?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
}

async function show(): Promise<void> {
  open.value = true
  await nextTick()
  if (!open.value) return
  const items = menuItems()
  const focused = items.findIndex((item) => item.getAttribute('aria-current') === 'page')
  items[Math.max(0, focused)]?.focus()
}

function hide(returnFocus: boolean): void {
  open.value = false
  if (returnFocus) trigger.value?.focus()
}

function toggle(): void {
  if (open.value) hide(false)
  else void show()
}

function onTriggerKeydown(event: KeyboardEvent): void {
  if (event.key !== 'ArrowDown' || open.value) return
  event.preventDefault()
  void show()
}

function onMenuKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' || event.key === 'Tab') {
    if (event.key === 'Escape') event.preventDefault()
    hide(event.key === 'Escape')
    return
  }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  event.preventDefault()
  const items = menuItems()
  const focused = items.findIndex((item) => item === document.activeElement)
  const step = event.key === 'ArrowDown' ? 1 : -1
  items[(focused + step + items.length) % items.length]?.focus()
}

function onPointerDown(event: PointerEvent): void {
  if (host.value && event.target instanceof Node && !host.value.contains(event.target)) hide(false)
}

watch(open, (isOpen) => {
  if (isOpen) window.addEventListener('pointerdown', onPointerDown, true)
  else window.removeEventListener('pointerdown', onPointerDown, true)
})

watch(
  () => route.fullPath,
  () => hide(false)
)

onBeforeUnmount(() => window.removeEventListener('pointerdown', onPointerDown, true))
</script>

<template>
  <div ref="host" class="relative shrink-0" data-testid="nav-menu">
    <button
      ref="trigger"
      type="button"
      class="nav-menu-key focus-ring flat-control-feedback flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-control border border-border px-2.5 whitespace-nowrap"
      :class="open ? 'bg-surface-raised text-text' : 'bg-surface text-text hover:bg-surface-raised'"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-label="keyLabel"
      :title="keyLabel"
      data-testid="nav-menu-trigger"
      @click="toggle"
      @keydown="onTriggerKeydown"
    >
      <svg class="size-4 shrink-0 text-text-muted" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M2.5 4h11M2.5 8h11M2.5 12h11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
      </svg>
      <span class="nav-menu-label text-body font-medium" data-testid="nav-menu-label">{{ current?.label ?? 'Screens' }}</span>
      <span v-if="risks > 0" aria-hidden="true">
        <NavAlertCount :count="risks" :label="riskLabel" tone="danger" icon="security" />
      </span>
      <svg class="nav-menu-caret size-3.5 shrink-0 text-text-subtle" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="m4 6.5 4 4 4-4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>

    <Transition name="popover" @before-leave="(element) => element.setAttribute('inert', '')">
      <div
        v-if="open"
        ref="menu"
        class="absolute left-0 top-full z-(--z-overlay) mt-1.5 flex max-h-[calc(100vh-64px)] w-[308px] origin-top-left flex-col gap-0.5 overflow-y-auto rounded-card border border-border-strong bg-surface p-1 shadow-(--shadow-lift)"
        role="menu"
        aria-label="Screens"
        data-testid="nav-menu-list"
        @keydown="onMenuKeydown"
      >
        <template v-for="page in NAV_PAGES" :key="page.to">
          <div v-if="page.apart" class="mx-2 my-0.5 border-t border-border" role="separator" />
          <RouterLink
            :to="page.to"
            role="menuitem"
            class="focus-ring grid min-h-12 shrink-0 cursor-pointer grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-control px-3 py-1.5 outline-offset-[-2px] transition-colors"
            :class="current?.to === page.to ? 'selected-row' : 'hover:bg-surface-hover'"
            :aria-current="current?.to === page.to ? 'page' : undefined"
            data-testid="nav-menu-item"
          >
            <NavPageIcon :icon="page.icon" :class="current?.to === page.to ? 'text-accent-strong' : 'text-text-subtle'" />
            <span class="min-w-0">
              <span class="block truncate text-body font-semibold text-text" data-testid="nav-menu-item-name">{{ page.label }}</span>
              <span class="block truncate text-caption" :class="current?.to === page.to ? 'text-text-muted' : 'text-text-subtle'">
                {{ page.holds }}
              </span>
            </span>
            <NavAlertCount
              v-if="alerts(page.alert) > 0"
              :count="alerts(page.alert)"
              :label="alertLabel(page.alert, alerts(page.alert))"
              :tone="alertTone(page.alert)"
            />
          </RouterLink>
        </template>
      </div>
    </Transition>
  </div>
</template>
