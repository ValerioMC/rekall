<script setup lang="ts">
import { ref } from 'vue'
import PopoverMenu, { type PopoverMenuEntry } from '@/components/ui/PopoverMenu.vue'

/** The three dots of a knowledge sheet, with what else can be done to the record it shows. */
defineProps<{ entries: readonly PopoverMenuEntry[]; label: string; testid: string }>()

const emit = defineEmits<{ pick: [id: string] }>()

const open = ref(false)
</script>

<template>
  <PopoverMenu v-model:open="open" :entries="entries" :label="label" align="right" @pick="emit('pick', $event)">
    <template #trigger="{ toggle }">
      <button
        type="button"
        class="focus-ring grid size-7 cursor-pointer place-items-center rounded-key text-text-muted transition-colors duration-(--motion-quick) hover:bg-surface-raised hover:text-text"
        :aria-label="label"
        :title="label"
        aria-haspopup="menu"
        :aria-expanded="open"
        data-popover-trigger
        :data-testid="testid"
        @click="toggle"
      >
        <svg class="size-4" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <circle cx="3.5" cy="8" r="1.3" /><circle cx="8" cy="8" r="1.3" /><circle cx="12.5" cy="8" r="1.3" />
        </svg>
      </button>
    </template>
  </PopoverMenu>
</template>
