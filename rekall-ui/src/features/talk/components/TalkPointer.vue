<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { elementWord } from '@/features/talk/lib/element-word'
import { labelOf } from '@/features/talk/lib/pointed-element'

/** The outline around what a click would pick, and how to leave. It is drawn over the page and never takes a press. */
const props = defineProps<{ target: Element | null }>()

interface Box {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

const ROOM_FOR_LABEL = 28

const box = ref<Box | null>(null)
const glides = ref(false)
const label = computed(() => (props.target ? `${labelOf(props.target)} · ${elementWord(props.target.localName)}` : ''))

function visibleBox(element: Element): Box {
  const rect = element.getBoundingClientRect()
  const left = Math.max(0, rect.left)
  const top = Math.max(0, rect.top)
  return {
    left,
    top,
    width: Math.max(0, Math.min(window.innerWidth, rect.right) - left),
    height: Math.max(0, Math.min(window.innerHeight, rect.bottom) - top)
  }
}

function place(): void {
  box.value = props.target && visibleBox(props.target)
}

function followScroll(): void {
  glides.value = false
  place()
}

watch(
  () => props.target,
  (_, previous) => {
    glides.value = Boolean(previous)
    place()
  },
  { immediate: true }
)

onMounted(() => {
  document.documentElement.toggleAttribute('data-pointing', true)
  window.addEventListener('scroll', followScroll, { capture: true, passive: true })
  window.addEventListener('resize', followScroll)
})

onBeforeUnmount(() => {
  document.documentElement.toggleAttribute('data-pointing', false)
  window.removeEventListener('scroll', followScroll, { capture: true })
  window.removeEventListener('resize', followScroll)
})
</script>

<template>
  <Teleport to="body">
    <div class="pointer-events-none fixed inset-0 z-(--z-popover) overflow-hidden" data-testid="talk-pointer">
      <div
        v-if="box"
        class="talk-outline absolute top-0 left-0 rounded-control bg-accent-soft outline-2 -outline-offset-2 outline-accent"
        :class="glides && 'talk-outline--glides'"
        :style="{ transform: `translate(${box.left}px, ${box.top}px)`, width: `${box.width}px`, height: `${box.height}px` }"
        data-testid="talk-outline"
      >
        <span
          class="absolute left-0 max-w-80 truncate rounded-key bg-accent px-1.75 py-0.5 text-caption font-semibold text-accent-ink"
          :class="box.top < ROOM_FOR_LABEL ? 'top-0' : 'bottom-[calc(100%+2px)]'"
        >{{ label }}</span>
      </div>
      <div class="@container/talk absolute inset-x-4 bottom-16">
        <div class="flex justify-center pr-[23rem] @min-[56rem]/talk:pr-[27rem]">
          <p class="talk-hint flex items-center gap-2 rounded-full border border-border-strong bg-surface-raised px-3.5 py-1.75 text-small whitespace-nowrap text-text shadow-lift" role="status">
            Click what you mean
            <span><kbd class="rounded-key px-1.25 py-px text-micro shadow-[inset_0_0_0_1px_var(--color-border-strong)]">Esc</kbd> cancels</span>
          </p>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.talk-outline--glides {
  transition: transform var(--motion-quick) var(--ease-move);
}

.talk-hint {
  animation: talk-hint-in var(--motion-quick) var(--ease-enter);
}

@keyframes talk-hint-in {
  from {
    opacity: 0;
  }
}
</style>
