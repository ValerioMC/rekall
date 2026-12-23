<script setup lang="ts">
import { defineAsyncComponent, onMounted, onUnmounted, ref } from 'vue'
import FirstRunSetup from '@/features/settings/components/FirstRunSetup.vue'
import DatabaseUnreachable from '@/features/settings/components/DatabaseUnreachable.vue'
import ShellDock from '@/components/shell/ShellDock.vue'
import ConsoleHeaderHost from '@/components/console/ConsoleHeaderHost.vue'
import AppHeaderChrome from '@/components/shell/AppHeaderChrome.vue'
import LeaveDialog from '@/components/shell/LeaveDialog.vue'
import SendBackConfirm from '@/features/review/components/SendBackConfirm.vue'
import { subscribeToFrame } from '@/common/stream/consoleEventStream'
import { startChecklistRecovery } from '@/features/steps/composables/useChecklistRecovery'
import { usePreferenceEffects } from '@/features/settings/composables/usePreferenceEffects'
import CommandPalette from '@/features/search/components/CommandPalette.vue'
import { usePageVisits } from '@/composables/usePageVisits'
import { usePaletteShortcut } from '@/features/search/composables/usePaletteShortcut'
import { usePaletteStore } from '@/features/search/store/palette.store'
import UpdateDialog from '@/components/shell/UpdateDialog.vue'
import AppLogo from '@/components/ui/AppLogo.vue'
import AppToaster from '@/components/ui/AppToaster.vue'
import SessionLaunchConflict from '@/features/claude/components/SessionLaunchConflict.vue'
import { usePictureCleanupStore } from '@/features/picture/store/pictureCleanup.store'
import { usePreviewStore } from '@/features/preview/store/usePreviewStore'
import { fetchDatabaseStatus } from '@/features/settings/api/settings.api'
import { useConsoleStore } from '@/stores/console.store'
import { useClaudeConnectionStore } from '@/features/claude/store/claudeConnection.store'
import { useClaudeCommandUpdateStore } from '@/features/claude/store/claudeCommandUpdate.store'
import { useCodexStore } from '@/features/codex/store/codex.store'
import { useAntigravityStore } from '@/features/antigravity/store/antigravity.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useUpdateStore } from '@/features/settings/store/update.store'
import { useToastStore } from '@/stores/toast.store'
import { useTokenUsageStore } from '@/features/tokens/store/tokenUsage.store'
import { useVulnerabilityStore } from '@/features/vulnerability/store/vulnerability.store'
import WorkingSetBar from '@/features/workingset/components/WorkingSetBar.vue'
import { useWorkingSetFollowsRoute } from '@/features/workingset/composables/useWorkingSetFollowsRoute'
import { useWorkingSetStore } from '@/features/workingset/store/workingSet.store'
import { useFollowSelectedChat } from '@/features/chat/composables/useFollowSelectedChat'
import { useTalkSession } from '@/features/talk/composables/useTalkSession'
import { talkKey } from '@/features/talk/lib/talk-subject'
import { useTalkStore } from '@/features/talk/store/talk.store'
import type { DatabaseStatus } from '@/features/settings/model/settings'

const TalkPanel = defineAsyncComponent(() => import('@/features/talk/components/TalkPanel.vue'))

const store = useConsoleStore()
const palette = usePaletteStore()
const terminals = useTerminalStore()
const update = useUpdateStore()
const toast = useToastStore()
const talk = useTalkStore()
const talkSession = useTalkSession()
const status = ref<DatabaseStatus | null>(null)
const failed = ref(false)

useFollowSelectedChat()
usePaletteShortcut()
usePreferenceEffects()
const { routeTransition } = usePageVisits()
useWorkingSetFollowsRoute()

let refreshing = false
let stopPullRequestUpdates: (() => void) | undefined
let stopChecklistRecovery: (() => void) | undefined

async function refreshWhatChangedElsewhere(): Promise<void> {
  if (refreshing || status.value?.status !== 'READY') return
  if (document.visibilityState !== 'visible' || store.saveState !== 'saved') return
  refreshing = true
  try {
    await Promise.all([
      store.refreshEverything(),
      terminals.load(),
      useTokenUsageStore().load(),
      usePreviewStore().loadAll().catch(() => undefined)
    ])
  } catch (caught) {
    toast.notifyError(caught)
  } finally {
    refreshing = false
  }
}

onMounted(async () => {
  try {
    status.value = await fetchDatabaseStatus()
    if (status.value.status === 'READY') {
      await store.load()
      stopChecklistRecovery = startChecklistRecovery(store.reconcileSteps, (caught) => toast.notifyError(caught))
      stopPullRequestUpdates = subscribeToFrame('pull-request', () => {
        void store.refreshTasks().catch((caught: unknown) => toast.notifyError(caught))
      })
      void terminals.load()
      void useClaudeConnectionStore().load().catch(() => undefined)
      void useClaudeCommandUpdateStore().load().catch(() => undefined)
      void useCodexStore().loadSetup().catch(() => undefined)
      void useAntigravityStore().loadSetup().catch(() => undefined)
      // Opened only once the database is there: the store's stream would otherwise retry forever.
      void useTokenUsageStore().load().catch((caught: unknown) => toast.notifyError(caught))
      void useVulnerabilityStore().load().catch((caught: unknown) => toast.notifyError(caught))
      void useWorkingSetStore().load().catch((caught: unknown) => toast.notifyError(caught))
      void usePictureCleanupStore().load().catch((caught: unknown) => toast.notifyError(caught))
      void usePreviewStore().loadAll().catch(() => undefined)
      void update.checkAtStartup()
    }
  } catch {
    failed.value = true
  }
  window.addEventListener('focus', refreshWhatChangedElsewhere)
  document.addEventListener('visibilitychange', refreshWhatChangedElsewhere)
})

onUnmounted(() => {
  stopPullRequestUpdates?.()
  stopChecklistRecovery?.()
  window.removeEventListener('focus', refreshWhatChangedElsewhere)
  document.removeEventListener('visibilitychange', refreshWhatChangedElsewhere)
})
</script>

<template>
  <LeaveDialog />
  <AppToaster />
  <template v-if="status">
    <template v-if="status.status === 'READY'">
      <div class="console-page flex h-full flex-col">
        <AppHeaderChrome />
        <ConsoleHeaderHost />
        <WorkingSetBar />
        <div class="relative flex min-h-0 flex-1 flex-col overflow-x-clip">
          <router-view v-slot="{ Component }">
            <Transition v-bind="routeTransition()">
              <component :is="Component" />
            </Transition>
          </router-view>
        </div>
        <ShellDock />
      </div>
      <Transition name="talk-sheet" :css="!talk.instant" @before-leave="(element) => element.setAttribute('inert', '')">
        <TalkPanel v-if="talk.subject && talkSession" :key="talkKey(talk.subject)" :subject="talk.subject" :session="talkSession" />
      </Transition>
      <Transition name="dialog">
        <CommandPalette v-if="palette.isOpen" />
      </Transition>
      <SendBackConfirm />
      <SessionLaunchConflict />
      <UpdateDialog v-if="update.promptOpen" />
    </template>
    <FirstRunSetup v-else-if="status.status === 'SETUP_NEEDED'" />
    <DatabaseUnreachable v-else :status="status" />
  </template>
  <div
    v-else-if="failed"
    class="grid h-full place-items-center p-6 text-center text-body text-text-subtle"
  >
    Rekall couldn't be reached. Make sure it's running, then reload the page.
  </div>
  <div v-else class="fade-in grid h-full place-items-center" role="status" aria-live="polite">
    <span class="sr-only">Loading</span>
    <AppLogo :size="40" class="halo animate-pulse rounded-card" aria-hidden="true" />
  </div>
</template>
