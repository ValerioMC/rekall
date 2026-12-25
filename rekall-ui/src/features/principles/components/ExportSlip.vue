<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import SheetGlyph from './SheetGlyph.vue'
import TransferGlyph from './TransferGlyph.vue'
import AppButton from '@/components/ui/AppButton.vue'
import DropPanel from '@/components/ui/DropPanel.vue'
import { exportedCount, leftOutNote, type ExportLine } from '@/features/principles/lib/principle-export'

const props = defineProps<{ projectTitle: string; fileName: string; url: string; lines: readonly ExportLine[] }>()

const open = defineModel<boolean>('open', { default: false })

const started = ref(false)
const slip = useTemplateRef<HTMLElement>('slip')
const host = useTemplateRef<HTMLElement>('host')
const total = computed(() => exportedCount(props.lines))
const note = computed(() => leftOutNote(props.lines))

function focusKey(): void {
  host.value?.querySelector<HTMLElement>('[data-testid="principles-export"]')?.focus()
}

watch(open, async (isOpen) => {
  if (!isOpen) {
    const focusInside = slip.value?.contains(document.activeElement) === true
    await nextTick()
    if (focusInside) focusKey()
    return
  }
  started.value = false
  await nextTick()
  slip.value?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true })
})
</script>

<template>
  <div ref="host">
    <DropPanel v-model:open="open" label="Export principles" arrival="feed">
      <template #trigger="{ toggle }">
        <AppButton
          size="sm"
          variant="quiet"
          :class="open && 'bg-surface-hover! text-text!'"
          :aria-expanded="open"
          data-testid="principles-export"
          @click="toggle"
        >
          <TransferGlyph direction="out" />
          Export
        </AppButton>
      </template>

      <div ref="slip" class="slip" data-testid="export-slip">
        <h3 class="text-title font-semibold text-text">Export principles</h3>
        <p class="note">One file with everything {{ projectTitle }} follows, to import in a project of another Rekall.</p>

        <ul class="manifest">
          <li v-for="line in lines" :key="line.id" :class="line.under && 'pl-4'" :data-testid="`export-line-${line.id}`">
            <strong>{{ line.name }}</strong>
            <span>{{ line.words }}</span>
            <b>{{ line.count }}</b>
          </li>
          <li class="sum" data-testid="export-total">
            <strong>In the file</strong>
            <b>{{ total }}</b>
          </li>
        </ul>
        <p class="note">{{ note }}</p>

        <div class="mt-3.5 grid gap-2.5">
          <span class="flex min-w-0 items-center gap-2 text-small text-text">
            <SheetGlyph :class="started && 'leaving'" />
            <code class="wrap-anywhere">{{ fileName }}</code>
          </span>
          <div class="flex h-8 items-center justify-between">
            <span v-if="started" class="fade-in inline-flex items-center gap-1.5 font-medium text-text" role="status" data-testid="export-started">
              <svg class="size-3.5 shrink-0 text-safe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path class="tick" d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
              Download started
            </span>
            <a
              :href="url"
              :download="fileName"
              class="focus-ring inline-flex items-center justify-center gap-2 rounded-control"
              :class="started ? 'key-slate h-7 px-3 text-caption font-medium' : 'key-gold h-8 w-full text-body font-semibold'"
              data-testid="export-download"
              @click="started = true"
            >
              <TransferGlyph v-if="!started" direction="out" />
              {{ started ? 'Download again' : 'Download' }}
            </a>
          </div>
        </div>
      </div>
    </DropPanel>
  </div>
</template>

<style scoped>
.slip {
  width: min(348px, calc(100cqw - 40px));
  padding: 16px;
}

.note {
  margin-top: 3px;
  color: var(--color-text-subtle);
  font-size: var(--text-caption);
  text-wrap: pretty;
}

.manifest {
  margin: 12px 0 10px;
  font-size: var(--text-small);
}

.manifest li {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding-block: 6px;
  border-top: 1px solid var(--color-border);
}

.manifest strong {
  overflow-wrap: anywhere;
  color: var(--color-text);
  font-weight: 500;
}

.manifest span {
  color: var(--color-text-subtle);
  font-size: var(--text-caption);
  white-space: nowrap;
}

.manifest b {
  margin-left: auto;
  color: var(--color-text);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.manifest .sum {
  border-top-color: var(--color-border-field);
}

.manifest .sum :is(strong, b) {
  font-weight: 600;
}

.leaving {
  animation: leave var(--motion-slow) var(--ease-move);
}

.tick {
  stroke-dasharray: 22;
  animation: draw var(--motion-slow) var(--ease-enter) var(--motion-quick) both;
}

@keyframes leave {
  55% {
    opacity: 0;
    transform: translateY(12px);
  }

  56% {
    opacity: 0;
    transform: none;
  }
}

@keyframes draw {
  from {
    stroke-dashoffset: 22;
  }
}
</style>
