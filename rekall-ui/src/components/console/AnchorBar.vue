<script setup lang="ts">
import { ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import HeaderStatus from '@/components/console/HeaderStatus.vue'
import SettingsTrigger from '@/components/console/SettingsTrigger.vue'
import { useConsoleStore } from '@/stores/console.store'

const emit = defineEmits<{ openSettings: []; openTags: [] }>()

const store = useConsoleStore()
const { saveState } = storeToRefs(store)

const SAVE_LABEL = { saved: 'Saved', unsaved: 'Unsaved', saving: 'Saving' } as const

const SAVE_DOT = {
  saved: 'bg-safe',
  unsaved: 'bg-warn',
  saving: 'bg-accent animate-pulse'
} as const

const justSaved = ref(false)
watch(saveState, (value, previous) => {
  if (value === 'saved' && previous !== 'saved') {
    justSaved.value = false
    requestAnimationFrame(() => {
      justSaved.value = true
      setTimeout(() => (justSaved.value = false), 340)
    })
  }
})
</script>

<template>
  <Teleport defer to="#app-header-status">
    <HeaderStatus />
  </Teleport>
  <Teleport defer to="#app-header-actions">
    <div class="header-capsule" role="group" aria-label="Tools">
      <!-- The dot's colour carries the save state; the word stays for screen readers and as the tooltip. -->
      <p
        class="grid size-5 place-items-center text-small"
        :class="saveState === 'unsaved' ? 'text-warn' : 'text-text-subtle'"
        :title="SAVE_LABEL[saveState]"
        role="status"
        aria-live="polite"
        data-testid="save-state"
      >
        <span
          class="size-1.5 rounded-full transition-colors"
          :class="[SAVE_DOT[saveState], justSaved && 'settle']"
          aria-hidden="true"
        />
        <span class="sr-only">{{ SAVE_LABEL[saveState] }}</span>
      </p>
      <button
        type="button"
        class="header-key focus-ring"
        data-testid="tags-trigger"
        aria-label="Tags"
        title="Tags"
        @click="emit('openTags')"
      >
        <!-- Drawn in the chrome's grey like the cog beside it: a lit crimson glyph here was the
             only coloured icon in the bar, and colour up here means state, not a menu. -->
        <svg class="size-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M3.5 12.1V4.6a1.1 1.1 0 0 1 1.1-1.1h7.5a1.1 1.1 0 0 1 .78.32l7.8 7.8a1.1 1.1 0 0 1 0 1.56l-7.5 7.5a1.1 1.1 0 0 1-1.56 0l-7.8-7.8a1.1 1.1 0 0 1-.32-.78Z"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linejoin="round"
          />
          <circle cx="8.2" cy="8.2" r="1.5" fill="currentColor" />
        </svg>
      </button>
      <SettingsTrigger @open="emit('openSettings')" />
    </div>
  </Teleport>
</template>
