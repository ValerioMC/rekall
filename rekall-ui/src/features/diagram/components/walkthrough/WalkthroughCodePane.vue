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
 * The live source beside the diagram: every file the walkthrough touches as a tab, the whole file
 * open on the lines of the step, where those lines are today. A link the code moved away from says
 * what became of it above the file.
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
const stepCounts = computed(() => new Map(files.value.map((name) => [name, props.beats.filter((candidate) => sourcesOf(props.links, candidate).some((source) => source.file === name)).length])))

const { excerpt, failure } = useSourceFile(toRef(props, 'diagramId'), file)

watch(
  () => props.position,
  () => {
    chosenFile.value = null
  }
)

function openTab(name: string): void {
  if (sources.value.some((source) => source.file === name)) {
    chosenFile.value = name
    return
  }
  emit('walk', firstBeatInFile(props.beats, props.links, name))
}
</script>

<template>
  <section class="flex min-h-0 flex-col bg-surface" aria-label="Source" data-testid="walkthrough-code">
    <div class="flex h-9 shrink-0 items-stretch overflow-x-auto border-b border-border" role="tablist" aria-label="Files of the walkthrough">
      <button
        v-for="name in files"
        :key="name"
        role="tab"
        class="focus-ring relative flex items-center gap-2 border-r border-border px-3 font-mono text-small whitespace-nowrap transition-colors"
        :class="name === file ? 'bg-canvas text-text tab-current' : 'text-text-subtle hover:text-text'"
        :aria-selected="name === file"
        :title="name"
        data-testid="code-tab"
        @click="openTab(name)"
      >
        {{ baseOf(name) }}
        <span v-if="fileTone(drift, name)" class="file-drift" :class="`is-${fileTone(drift, name)}`" aria-label="Its code drifted" data-testid="code-tab-drift" />
        <span class="min-w-[18px] rounded-full border border-border-strong px-1.5 text-center font-mono text-micro tabular-nums" :class="name === file && 'border-accent/35 text-accent-strong'">{{ stepCounts.get(name) }}</span>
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
.tab-current::after {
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
