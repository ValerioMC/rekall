<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import CodeFileView from './CodeFileView.vue'
import LinkDriftNote from './LinkDriftNote.vue'
import { useSourceFile } from '@/features/diagram/composables/useSourceFile'
import { baseOf, folderOf, spanLabel } from '@/features/diagram/lib/source-label'
import { fileTone, linkDriftOf, liveSource, toneOf, type SheetDrift } from '@/features/diagram/lib/link-drift'
import { filesOfWalkthrough, firstBeatInFile, linkedMethods, sourcesOf } from '@/features/diagram/lib/walkthrough/code-links'
import type { WalkthroughBeat } from '@/features/diagram/lib/walkthrough/walkthrough-beats'
import type { CodeLinks } from '@/features/diagram/model/diagram'
import type { DiagramId } from '@/model/branded'

/**
 * The live source beside the diagram: the files of the step being read as tabs first, the rest of
 * the walkthrough's files folded behind them, the whole file open on the lines of the step, where
 * those lines are today. A link the code moved away from says what became of it above the file.
 */
const props = defineProps<{
  diagramId: DiagramId
  beats: readonly WalkthroughBeat[]
  position: number
  onScenario: boolean
  links: CodeLinks
  drift: SheetDrift
  /** The commit the links were written at, short. */
  since: string | null
  keyboardStepping?: boolean
}>()

const emit = defineEmits<{ walk: [index: number] }>()

const chosenFile = ref<string | null>(null)
const showingAll = ref(false)

const beat = computed(() => (props.onScenario ? null : props.beats[props.position] ?? null))
const sources = computed(() => (beat.value ? sourcesOf(props.links, beat.value) : []))
const files = computed(() => filesOfWalkthrough(props.beats, props.links))
const file = computed(() => chosenFile.value ?? sources.value[0]?.file ?? null)
const sourceIndex = computed(() => sources.value.findIndex((source) => source.file === file.value))
const linkDrift = computed(() => (beat.value && sourceIndex.value >= 0 ? linkDriftOf(props.drift, beat.value.key, sourceIndex.value) : null))
const span = computed(() => {
  const stored = sources.value[sourceIndex.value]
  return stored ? liveSource(stored, linkDrift.value) : null
})
const methods = computed(() => linkedMethods(props.beats, props.links, props.position))
const ownFiles = computed(() => [...new Set(sources.value.map((source) => source.file))])
const otherFiles = computed(() => (ownFiles.value.length === 0 ? files.value : files.value.filter((name) => !ownFiles.value.includes(name))))
const shownOthers = computed(() => (ownFiles.value.length === 0 || showingAll.value ? otherFiles.value : []))
const stepCounts = computed(() => new Map(files.value.map((name) => [name, props.beats.filter((candidate) => sourcesOf(props.links, candidate).some((source) => source.file === name)).length])))

const { excerpt, failure } = useSourceFile(toRef(props, 'diagramId'), file)

watch(
  () => props.position,
  () => {
    chosenFile.value = null
  }
)

/** A file of the step opens on its lines; another file walks to the first step that cites it. */
function openTab(name: string): void {
  if (sources.value.some((source) => source.file === name)) {
    chosenFile.value = name
    return
  }
  emit('walk', firstBeatInFile(props.beats, props.links, name))
}

defineExpose({ openFile: openTab })
</script>

<template>
  <section class="flex min-h-0 flex-col bg-surface" aria-label="Source" data-testid="walkthrough-code">
    <div class="flex h-9 shrink-0 items-stretch overflow-x-auto border-b border-border" role="tablist" aria-label="Files of the walkthrough">
      <template v-if="ownFiles.length > 0">
        <span class="tabs-group" data-testid="code-step-group">This step · {{ ownFiles.length }}</span>
        <button
          v-for="name in ownFiles"
          :key="name"
          role="tab"
          class="code-tab focus-ring"
          :class="{ 'is-current': name === file }"
          :aria-selected="name === file"
          :title="name"
          data-testid="code-tab"
          @click="openTab(name)"
        >
          <span class="own-dot" aria-hidden="true" />
          {{ baseOf(name) }}
          <span v-if="fileTone(drift, name)" class="file-drift" :class="`is-${fileTone(drift, name)}`" aria-label="Its code drifted" data-testid="code-tab-drift" />
          <span class="tab-count tabular-nums">{{ stepCounts.get(name) }}</span>
        </button>
        <button
          v-if="otherFiles.length > 0"
          type="button"
          class="code-tab is-more focus-ring"
          :aria-expanded="showingAll"
          data-testid="code-all-files"
          @click="showingAll = !showingAll"
        >
          {{ showingAll ? 'Only this step' : `All files (${files.length})` }}
        </button>
      </template>
      <button
        v-for="name in shownOthers"
        :key="name"
        role="tab"
        class="code-tab focus-ring"
        :class="{ 'is-current': name === file }"
        :aria-selected="name === file"
        :title="name"
        data-testid="code-tab"
        @click="openTab(name)"
      >
        {{ baseOf(name) }}
        <span v-if="fileTone(drift, name)" class="file-drift" :class="`is-${fileTone(drift, name)}`" aria-label="Its code drifted" data-testid="code-tab-drift" />
        <span class="tab-count tabular-nums">{{ stepCounts.get(name) }}</span>
      </button>
    </div>

    <div v-if="file !== null" class="flex h-8 shrink-0 items-center gap-1.5 border-b border-border bg-canvas px-3 font-mono text-caption text-text-subtle" data-testid="code-crumbs">
      <span class="min-w-0 truncate">{{ folderOf(file) }}</span>
      <span class="shrink-0 text-text-muted">{{ baseOf(file) }}</span>
      <template v-if="span?.symbol">
        <span class="shrink-0" aria-hidden="true">›</span>
        <span class="shrink-0 font-medium text-text">{{ span.symbol }}</span>
      </template>
      <span v-if="span" class="ml-auto shrink-0 pl-3 tabular-nums text-accent-strong">{{ spanLabel(span) }}</span>
    </div>
    <LinkDriftNote v-if="linkDrift" :drift="linkDrift" :since="since" />

    <p v-if="beat === null" class="m-4 text-small leading-relaxed text-text-subtle" data-testid="code-waiting">Each step opens the lines it describes here.</p>
    <p v-else-if="file === null" class="m-4 rounded-control border border-dashed border-border px-3 py-2.5 text-small leading-relaxed text-text-subtle" data-testid="code-unlinked">This step is not linked to a place in the code.</p>
    <p v-else-if="failure" class="m-4 text-small leading-relaxed text-text-muted" role="status" data-testid="code-failure">{{ failure }}</p>
    <div v-else-if="!excerpt" class="flex flex-col gap-2 bg-canvas px-4 py-4" role="status" aria-busy="true">
      <span class="sr-only">Loading the code</span>
      <span v-for="index in 8" :key="index" class="skeleton h-3 rounded-key" :style="{ width: `${30 + ((index * 23) % 55)}%` }" />
    </div>
    <CodeFileView
      v-else
      :excerpt="excerpt"
      :keyboard-stepping="keyboardStepping"
      :start="span?.startLine ?? null"
      :end="span?.endLine ?? null"
      :tone="linkDrift ? toneOf(linkDrift.kind) : null"
      :methods="methods"
      :position="position"
      @walk="emit('walk', $event)"
    />
  </section>
</template>

<style scoped>
.code-tab {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border-right: 1px solid var(--color-border);
  font-family: var(--font-mono);
  font-size: var(--text-small);
  white-space: nowrap;
  color: var(--color-text-subtle);
  transition: color var(--motion-quick) ease;
}

.code-tab:hover {
  color: var(--color-text);
}

.code-tab.is-current {
  background: var(--color-canvas);
  color: var(--color-text);
}

.code-tab.is-more {
  font-family: var(--font-sans);
  color: var(--color-text-muted);
}

.tab-count {
  min-width: 18px;
  padding: 0 6px;
  border: 1px solid var(--color-border-strong);
  border-radius: 9999px;
  text-align: center;
  font-size: var(--text-micro);
}

.is-current .tab-count {
  border-color: color-mix(in srgb, var(--color-accent) 35%, transparent);
  color: var(--color-accent-strong);
}

.own-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background: var(--color-text-muted);
}

.tabs-group {
  display: flex;
  align-items: center;
  padding: 0 10px;
  border-right: 1px solid var(--color-border);
  font-size: var(--text-micro);
  white-space: nowrap;
  color: var(--color-text-subtle);
}

.code-tab.is-current::after {
  content: '';
  position: absolute;
  inset-inline: 0;
  bottom: -1px;
  height: 2px;
  background: var(--color-accent);
}

.file-drift {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--color-warn);
}

.file-drift.is-broken {
  background: var(--color-danger);
}
</style>
