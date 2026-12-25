<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import PrincipleTalkGlyph from './PrincipleTalkGlyph.vue'
import AppButton from '@/components/ui/AppButton.vue'
import CopyGlyph from '@/components/ui/CopyGlyph.vue'

const props = defineProps<{ projectLabel: string | null; discussing: boolean; waiting: boolean }>()

const emit = defineEmits<{ discuss: []; write: []; newLanguage: [] }>()

const FLASH_MS = 1400
const ASK =
  '“Extract this project’s principles. What holds in any language goes under General, what holds for any project in its language under the language, what exists because of a framework under that framework, and the rest stays the project’s own.”'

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
  <div class="grid place-items-center bg-canvas px-6 pb-12 pt-11 text-center" data-testid="principles-empty">
    <div class="flex max-w-[580px] flex-col items-center gap-3">
      <div class="layers" aria-hidden="true">
        <span>general</span>
        <span>language</span>
        <span>framework</span>
        <span>project</span>
      </div>
      <h2 class="text-heading font-medium tracking-[-0.015em] text-text">Write how code must be written</h2>
      <p class="text-pretty">
        Start with a rule that holds in any language, or name a language and what you build on it. A project takes the
        ones it needs, and every session of it follows them.
      </p>
      <div class="mt-1 flex flex-wrap justify-center gap-2">
        <AppButton
          v-if="!discussing"
          :variant="waiting ? 'secondary' : 'primary'"
          title="Talk a rule over with a session"
          data-testid="principles-new"
          @click="emit('discuss')"
        >
          <PrincipleTalkGlyph />
          New principle
        </AppButton>
        <AppButton variant="secondary" data-testid="principles-empty-write" @click="emit('write')">
          <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3" /></svg>
          Write one by hand
        </AppButton>
        <AppButton variant="ghost" data-testid="principles-empty-language" @click="emit('newLanguage')">
          <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          New language
        </AppButton>
      </div>
      <p class="mt-3 text-caption text-text-subtle">Or let a session extract them from a project that already exists:</p>
      <div class="flex w-full items-start gap-2.5 rounded-control border border-border bg-surface px-3.5 py-3 text-left">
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
.layers {
  display: grid;
  gap: 4px;
  width: 268px;
  margin-bottom: 6px;
  color: var(--color-text-subtle);
  font-size: var(--text-micro);
}

.layers span {
  display: grid;
  place-items: center;
  height: 22px;
  border: 1px dashed var(--color-border-field);
  border-radius: var(--radius-key);
}

.layers span:nth-child(1) {
  margin-right: 48px;
  border-style: solid;
  background: var(--color-surface-raised);
  color: var(--color-text);
}

.layers span:nth-child(2) {
  margin-inline: 16px 32px;
}

.layers span:nth-child(3) {
  margin-inline: 32px 16px;
}

.layers span:nth-child(4) {
  margin-left: 48px;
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

:root:not([data-motion='reduced']) .layers span:nth-child(4) {
  animation-delay: calc(var(--motion-press) * 3);
}

@keyframes settle {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
}
</style>
