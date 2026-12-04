<script setup lang="ts">
import FormPanel from '@/components/ui/FormPanel.vue'

interface Shortcut {
  readonly keys: string
  readonly does: string
}

const SHORTCUTS: readonly Shortcut[] = [
  { keys: '⌘K', does: 'Search tasks, projects, notes and screens, or find a phrase in the text' },
  { keys: 'T', does: 'New task' },
  { keys: 'Q', does: 'Open the run queue' },
  { keys: 'J  K', does: 'On Review, move between the claims' },
  { keys: 'A', does: 'On Review, accept the open claim' },
  { keys: 'S', does: 'On Review, send the open claim back' },
  { keys: 'U', does: 'On Review, undo the last decision' },
  { keys: 'Esc', does: 'Close the sheet, dialog or palette in front' }
]
</script>

<template>
  <FormPanel title="Keyboard" description="Shortcuts are bare keys, and ignored while a field has focus." aria-label="Keyboard" data-testid="keyboard-section">
    <dl class="divide-y divide-border">
      <div v-for="shortcut in SHORTCUTS" :key="shortcut.keys" class="flex items-center justify-between gap-4 px-5 py-2.5">
        <dd class="order-first text-body text-text">{{ shortcut.does }}</dd>
        <dt>
          <kbd class="whitespace-nowrap rounded-key border border-b-2 border-border-strong bg-surface-raised px-1.5 font-mono text-micro text-text-muted">{{ shortcut.keys }}</kbd>
        </dt>
      </div>
    </dl>
  </FormPanel>
</template>
