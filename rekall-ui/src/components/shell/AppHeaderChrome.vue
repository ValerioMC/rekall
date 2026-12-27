<script setup lang="ts">
import { computed } from 'vue'
import HeaderNavigation from '@/components/shell/HeaderNavigation.vue'
import HeaderSessionProvider from '@/components/shell/HeaderSessionProvider.vue'
import { nativeVoice } from '@/features/voice/api/voice.api'
import GlobalDictation from '@/features/voice/components/GlobalDictation.vue'
import WindowsWindowControls from '@/components/console/WindowsWindowControls.vue'
import { desktopPlatform, isDesktopApp } from '@/common/native/desktop'
import { useProjectInView } from '@/composables/useProjectInView'
import { useConsoleStore } from '@/stores/console.store'

const isDesktop = isDesktopApp()
const platform = desktopPlatform()
const drawsWindowButtons = platform === 'windows'
const clearsTrafficLights = platform === 'macos'
const store = useConsoleStore()
const projectInView = useProjectInView()
const nameInView = computed(() => store.projects.find((project) => project.id === projectInView.value)?.title ?? null)
</script>

<template>
  <header
    :data-tauri-drag-region="isDesktop ? 'deep' : undefined"
    class="app-header @container/header sticky top-0 z-(--z-overlay) flex h-(--spacing-header) shrink-0 items-center border-b border-border bg-canvas"
  >
    <div
      class="app-header-grid grid h-full min-w-0 flex-1 items-center gap-3 px-3"
      :class="{ 'header-window-controls': drawsWindowButtons }"
    >
      <div class="flex min-w-0 items-center gap-2 self-stretch">
        <div v-if="clearsTrafficLights" class="w-16 shrink-0 self-stretch" aria-hidden="true"></div>
        <HeaderNavigation />
      </div>

      <div id="app-header-extra" class="flex min-w-0 items-center"></div>

      <div class="header-right col-start-3 row-start-1 flex min-w-0 items-center justify-end gap-2">
        <div class="flex min-w-0 items-center gap-2" data-testid="header-session">
          <GlobalDictation v-if="nativeVoice()" :project-id="projectInView" :project-name="nameInView" />
          <HeaderSessionProvider />
          <div
            id="app-header-status"
            class="header-capsule min-w-0 shrink empty:hidden"
            role="group"
            aria-label="Live status"
          ></div>
        </div>
        <div id="app-header-actions" class="contents"></div>
      </div>
    </div>
    <WindowsWindowControls v-if="drawsWindowButtons" />
  </header>
</template>
