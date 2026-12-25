<script setup lang="ts">
import SheetGlyph from './SheetGlyph.vue'

defineProps<{ over: boolean; compact: boolean }>()

const emit = defineEmits<{ choose: [] }>()
</script>

<template>
  <div class="tray" :class="{ over, compact }" data-testid="import-tray" @click="emit('choose')">
    <span class="lay">
      <SheetGlyph class="sheet" />
      <span class="slot" />
    </span>
    <span class="ask" :aria-hidden="over || undefined">
      <strong>Drop a principles file here</strong>
      <span>or choose the <code>.json</code> file that Export wrote in the other Rekall</span>
    </span>
    <span class="let" :aria-hidden="!over || undefined">
      <strong>Let go to read it</strong>
      <span class="text-text-muted">You will see what it brings first</span>
    </span>
  </div>
</template>

<style scoped>
.tray {
  display: grid;
  justify-items: center;
  gap: 16px;
  padding: 44px 24px 40px;
  border: 1px dashed var(--color-border-field);
  border-radius: var(--radius-card);
  background: var(--color-canvas);
  text-align: center;
  cursor: pointer;
  transition:
    border-color var(--motion-quick) var(--ease-move),
    background-color var(--motion-quick) var(--ease-move);
}

.compact {
  padding-block: 26px 24px;
}

.tray:hover {
  border-color: var(--color-text-subtle);
}

.lay {
  position: relative;
  display: grid;
  justify-items: center;
  width: 84px;
  height: 46px;
  color: var(--color-text-muted);
  overflow: clip;
  overflow-clip-margin: 20px;
}

.sheet {
  width: 34px;
  height: 34px;
  stroke-width: 1.1;
  transition:
    transform var(--motion-move) var(--ease-enter),
    color var(--motion-quick) var(--ease-move);
}

.slot {
  position: absolute;
  inset: auto 0 0;
  height: 12px;
  border: 1px solid var(--color-border-field);
  border-top: 0;
  border-radius: 0 0 var(--radius-control) var(--radius-control);
  background: var(--color-canvas);
  transition: border-color var(--motion-quick) var(--ease-move);
}

.ask,
.let {
  grid-area: 2 / 1;
  display: grid;
  gap: 3px;
  color: var(--color-text-subtle);
  font-size: var(--text-small);
  transition: opacity var(--motion-quick) var(--ease-move);
}

.tray strong {
  color: var(--color-text);
  font-size: var(--text-title);
  font-weight: 600;
}

.let {
  opacity: 0;
}

.over {
  border-color: var(--color-accent);
  border-style: solid;
  background: var(--color-accent-soft);
}

.over .sheet {
  color: var(--color-text);
  transform: translateY(-9px);
}

.over .slot {
  border-color: var(--color-accent);
  background: color-mix(in srgb, var(--color-accent) 14%, var(--color-canvas));
}

.over .ask {
  opacity: 0;
}

.over .let {
  opacity: 1;
}
</style>
