<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppEmptyState from '@/components/ui/AppEmptyState.vue'
import RestoredEntries from '@/features/knowledge/components/RestoredEntries.vue'
import TaskCodeChip from '@/features/knowledge/components/TaskCodeChip.vue'
import VersionComparison from '@/features/knowledge/components/VersionComparison.vue'
import ProjectPaneFrame from '@/features/project/components/ProjectPaneFrame.vue'
import { relativeTime } from '@/common/format/relative-time'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { entryDifference, proseOf, renamesOf } from '@/features/knowledge/lib/comparison'
import { useKnowledgeVersionsStore } from '@/features/knowledge/store/versions.store'
import type { RecordState } from '@/features/knowledge/model/version'
import type { KnowledgeVersionId, ProjectId } from '@/model/branded'

/** The kept versions of a page, a component or the blueprint, each compared with what is there now and restorable. */
const props = defineProps<{ projectId: ProjectId; recordId: string; name: string; current: RecordState; backTo: string }>()

const emit = defineEmits<{ restored: [] }>()

const KEPT_VERSIONS = 5

const store = useKnowledgeVersionsStore()
const { run, isRunning } = useAsyncAction()
const pickedId = ref<KnowledgeVersionId | null>(null)
const failedRecord = ref<string | null>(null)
const loadFailed = computed(() => failedRecord.value === props.recordId)

const versions = computed(() => store.versionsOf(props.recordId))
const picked = computed(() => versions.value.find((version) => version.id === pickedId.value) ?? versions.value[0] ?? null)
const renames = computed(() => (picked.value ? renamesOf(props.current, picked.value.snapshot, 'Restoring') : []))
const entries = computed(() => {
  const then = picked.value?.snapshot
  if (props.current.subject !== 'PAGE' || then?.subject !== 'PAGE') return null
  return entryDifference(props.current.entries, then.entries)
})

async function restore(): Promise<void> {
  const version = picked.value
  if (!version) return
  const restored = await run(() => store.restore(version).then(() => true), `${props.name} restored to the version from ${relativeTime(version.createdAt)}`)
  if (!restored) return
  pickedId.value = null
  emit('restored')
}

async function load(): Promise<void> {
  const { projectId, recordId } = props
  failedRecord.value = null
  const loaded = await run(() => store.load(projectId, recordId).then(() => true))
  if (props.recordId === recordId && !loaded) failedRecord.value = recordId
}

watch(
  () => props.recordId,
  () => {
    pickedId.value = null
    void load()
  },
  { immediate: true }
)
</script>

<template>
  <ProjectPaneFrame :label="`History of ${name}`" testid="knowledge-history" flush>
    <template #header>
      <div class="flex items-start gap-3 px-5 pb-3 pt-3.5">
        <div class="min-w-0 flex-1">
          <h2 class="truncate text-heading font-medium text-text">History of {{ name }}</h2>
          <p class="mt-1 text-small text-text-subtle">
            The last {{ KEPT_VERSIONS }} texts that an accepted change, a session or a restore replaced. Your own saves are not kept.
          </p>
        </div>
        <RouterLink v-slot="{ href, navigate }" :to="backTo" custom>
          <a :href="href" class="key-slate focus-ring inline-flex h-7 max-w-[240px] shrink-0 items-center gap-1.5 rounded-control px-3 text-caption font-medium" data-testid="history-back" @click="navigate">
            <svg class="size-3 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="m10 4-4 4 4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <span class="truncate">Back to {{ name }}</span>
          </a>
        </RouterLink>
      </div>
    </template>
    <Transition name="route-pane" @leave="(_element, done) => done()">
      <div v-if="picked" class="@container flex min-h-full flex-col">
        <div class="grid grow grid-cols-1 content-start @[920px]:grid-cols-[252px_minmax(0,1fr)] @[920px]:content-stretch">
          <ol class="flex flex-col gap-px border-b border-border p-3 @[920px]:border-b-0 @[920px]:border-r" :aria-label="`Versions of ${name}`">
            <li v-for="version in versions" :key="version.id">
              <button
                type="button"
                class="focus-ring w-full cursor-pointer rounded-control border px-2.5 py-2 text-left"
                :class="version.id === picked.id ? 'border-border-strong bg-surface-raised' : 'border-transparent hover:bg-surface-raised'"
                :aria-current="version.id === picked.id ? 'true' : undefined"
                :data-testid="`version-${version.id}`"
                @click="pickedId = version.id"
              >
                <span class="block text-body font-medium text-text">{{ relativeTime(version.createdAt) }}</span>
                <span class="block text-caption text-text-subtle">{{ version.reason }}</span>
              </button>
            </li>
          </ol>
          <Transition name="route-pane" @leave="(_element, done) => done()">
            <div :key="picked.id" class="@container flex min-w-0 flex-col gap-3 px-5 pb-8 pt-4">
              <div class="flex flex-wrap items-center gap-2">
                <p class="min-w-0 flex-1 basis-60 text-small text-text-muted" data-testid="version-why">
                  Until {{ relativeTime(picked.createdAt) }}. {{ picked.reason }}<template v-if="picked.sourceTaskCodes.length"> for
                    <TaskCodeChip v-for="code in picked.sourceTaskCodes" :key="code" :code="code" class="ml-1" /></template>
                </p>
                <AppButton variant="primary" :loading="isRunning" data-testid="version-restore" @click="restore">Restore this version</AppButton>
              </div>
              <p v-for="rename in renames" :key="rename" class="text-small text-text-muted" data-testid="version-rename">{{ rename }}</p>
              <VersionComparison :before="proseOf(current)" :after="proseOf(picked.snapshot)" before-title="Now" after-title="After you restore" />
              <RestoredEntries v-if="entries" :difference="entries" />
              <p class="text-caption text-text-subtle">Restoring keeps the text of now as a new version, so you can go back to it.</p>
            </div>
          </Transition>
        </div>
      </div>
      <div v-else-if="isRunning" class="skeleton m-5 h-40 rounded-card" aria-hidden="true" />
      <AppEmptyState v-else-if="loadFailed" class="m-5" title="History did not load" description="Check that Rekall is running, then try again.">
        <AppButton size="sm" @click="load">Retry</AppButton>
      </AppEmptyState>
      <p v-else class="px-5 py-10 text-center text-body text-text-muted" data-testid="history-empty">
        No earlier version of {{ name }}. One is kept each time an accepted change or a session replaces it.
      </p>
    </Transition>
  </ProjectPaneFrame>
</template>
