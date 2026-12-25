<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import CopyGlyph from '@/components/ui/CopyGlyph.vue'

const props = defineProps<{ projectLabel: string | null }>()

const emit = defineEmits<{ write: [] }>()

const FLASH_MS = 1400
const ASK =
  '“Extract this project’s principles. What holds for any project in its language goes under the language, what exists because of a framework under that framework, and the rest stays the project’s own.”'

const command = computed(() => `/rk project:${props.projectLabel ?? 'your-project'}`)
const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null

async function copy(): Promise<void> {
  await navigator.clipboard?.writeText(`${command.value} and ask: ${ASK}`)
  copied.value = true
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => (copied.value = false), FLASH_MS)
}

onUnmounted(() => {
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <div class="grid place-items-center rounded-card border border-dashed border-border-strong bg-surface px-6 py-14 text-center" data-testid="principles-empty">
    <div class="flex max-w-[560px] flex-col items-center gap-3">
      <div class="layers flex w-52 flex-col gap-1 text-micro text-text-subtle" aria-hidden="true">
        <span>language</span>
        <span class="ml-4">framework</span>
        <span class="ml-8">project</span>
      </div>
      <h2 class="text-heading font-medium tracking-[-0.015em] text-text">Write how code must be written</h2>
      <p>
        Principles live under a language, a framework of it, and a topic. A project takes what it is built with, and every
        session of it follows them.
      </p>
      <AppButton variant="primary" data-testid="principles-empty-write" @click="emit('write')">Write the first one</AppButton>
      <p class="mt-2 text-caption text-text-subtle">Or ask a session to do it, from a project that already exists:</p>
      <div class="flex w-full items-start gap-2.5 rounded-control border border-border bg-canvas px-3.5 py-3 text-left">
        <p class="min-w-0 flex-1 font-mono text-small leading-relaxed text-text">
          Run <span class="text-anchor">{{ command }}</span> and ask: {{ ASK }}
        </p>
        <button
          type="button"
          class="focus-ring grid size-7 shrink-0 cursor-pointer place-items-center rounded-control text-text-subtle hover:bg-surface-raised hover:text-anchor"
          :title="copied ? 'Copied' : 'Copy the sentence'"
          aria-label="Copy the sentence"
          data-testid="principles-empty-copy"
          @click="copy"
        >
          <CopyGlyph :copied="copied" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.layers span {
  display: grid;
  place-items: center;
  height: 22px;
  border: 1px dashed var(--color-border-field);
  border-radius: var(--radius-key);
}

:root:not([data-motion='reduced']) .layers span {
  animation: settle var(--motion-slow) var(--ease-enter) both;
}

:root:not([data-motion='reduced']) .layers span:nth-child(2) {
  animation-delay: var(--motion-press);
}

:root:not([data-motion='reduced']) .layers span:nth-child(3) {
  animation-delay: calc(var(--motion-press) * 2);
}

@keyframes settle {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
}
</style>
