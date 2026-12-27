<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import CommitReferenceRail from '@/features/commits/components/CommitReferenceRail.vue'
import { useDismissable } from '@/composables/useDismissable'
import ContextFillBadge from '@/features/context-fill/components/ContextFillBadge.vue'
import ContextSizeGroup from '@/features/context/components/ContextSizeGroup.vue'
import TaskRailGlyph, { type TaskRailGlyphName } from '@/features/task/components/TaskRailGlyph.vue'
import TaskRailGroup from '@/features/task/components/TaskRailGroup.vue'
import TaskRailIdentity from '@/features/task/components/TaskRailIdentity.vue'
import TaskBranchPanel from '@/features/worktree/components/TaskBranchPanel.vue'
import { useTaskBranchStore } from '@/features/worktree/store/taskBranch.store'
import { usePreferencesStore } from '@/features/settings/store/preferences.store'
import { useConsoleStore } from '@/stores/console.store'
import { isEpic } from '@/features/catalog/model/catalog'
import type { TaskRow } from '@/features/task/model/task-row'

/**
 * The task's properties beside every tab, grouped so the tabs keep their height: status and
 * anchor, dependencies, the context a session gets, and the git work. It folds to an icon bar, and the
 * choice is remembered per browser. The Plan tab remembers its own choice and starts folded, so the
 * steps and the step being read have the width. In a narrow column it stays an icon bar and opens
 * over the tab on request, so the tab keeps its width.
 */
const props = defineProps<{ row: TaskRow; onPlan?: boolean; overlay?: boolean }>()

const FOLDED_GROUPS: readonly { readonly glyph: TaskRailGlyphName; readonly label: string }[] = [
  { glyph: 'context', label: 'Context' },
  { glyph: 'git', label: 'Git' }
]

const preferences = usePreferencesStore()
const branches = useTaskBranchStore()
const consoleStore = useConsoleStore()
const { selectedTaskCommitReferences } = storeToRefs(consoleStore)

const task = computed(() => props.row.task)
const rail = ref<HTMLElement | null>(null)
const peeking = ref(false)
const rememberedCollapsed = computed(() => (props.onPlan ? preferences.planRailCollapsed : preferences.taskRailCollapsed))
const collapsed = computed(() => (props.overlay ? !peeking.value : rememberedCollapsed.value))
const width = computed(() => {
  if (collapsed.value) return 'w-13'
  return isEpic(task.value) ? 'w-46 @min-[65rem]/task:w-54 @min-[77.5rem]/task:w-62' : 'w-68'
})
const signature = computed(() => `${task.value.stepsDone}:${task.value.reviewState}:${task.value.updatedAt}`)
const fillSubject = computed(() => ({ taskId: task.value.id, stepId: null }))
const showsFill = computed(() => consoleStore.contextFillOf(fillSubject.value) !== null)
const commitCount = computed(() => selectedTaskCommitReferences.value.length)
const showsGit = computed(() => commitCount.value > 0 || branches.of(task.value.id) !== null)

watch(
  () => task.value.id,
  (id) => void consoleStore.loadContextFills(id).catch(() => undefined),
  { immediate: true }
)

useDismissable(rail, peeking, (target) => target instanceof Element && target.closest('#task-dependency-picker') !== null)

watch(
  () => [props.overlay, task.value.id],
  () => (peeking.value = false)
)

function toggle(): void {
  if (props.overlay) peeking.value = !peeking.value
  else if (props.onPlan) preferences.planRailCollapsed = !preferences.planRailCollapsed
  else preferences.taskRailCollapsed = !preferences.taskRailCollapsed
}
</script>

<template>
  <div v-if="overlay" class="w-13 shrink-0" aria-hidden="true" />
  <aside
    ref="rail"
    class="flex min-h-0 flex-col border-r border-border bg-surface transition-[width] duration-(--motion-move)"
    :class="[width, overlay ? 'absolute inset-y-0 left-0 z-(--z-sticky)' : 'shrink-0', { 'shadow-lift': overlay && !collapsed }]"
    aria-label="Task properties"
    data-testid="task-rail"
    :data-collapsed="collapsed"
  >
    <div class="flex h-11 shrink-0 items-center border-b border-border" :class="collapsed ? 'justify-center' : 'gap-2 pl-4 pr-3'">
      <h2 v-if="!collapsed" class="flex-1 text-small font-semibold text-text">Properties</h2>
      <button
        type="button"
        class="focus-ring grid size-7 cursor-pointer place-items-center rounded-control text-text-subtle transition-colors duration-(--motion-quick) hover:bg-surface-raised hover:text-text"
        :aria-label="collapsed ? 'Show the properties bar' : 'Fold the properties bar'"
        :aria-expanded="!collapsed"
        data-testid="task-rail-toggle"
        @click="toggle"
      >
        <TaskRailGlyph name="panel" />
      </button>
    </div>

    <div v-if="collapsed" class="flex flex-col items-center gap-1 py-2.5" data-testid="task-rail-icons">
      <button
        v-for="item in FOLDED_GROUPS"
        :key="item.glyph"
        type="button"
        class="focus-ring relative flex w-11 cursor-pointer flex-col items-center gap-0.5 rounded-control py-1.5 text-text-subtle transition-colors duration-(--motion-quick) hover:bg-surface-raised hover:text-text"
        :aria-label="`Show the properties bar, at ${item.label}`"
        @click="toggle"
      >
        <TaskRailGlyph :name="item.glyph" />
        <span class="text-caption" aria-hidden="true">{{ item.label }}</span>
        <span
          v-if="item.glyph === 'git' && commitCount > 0"
          class="absolute right-0.5 top-0.5 min-w-4 rounded-full border border-border-strong bg-surface-raised px-1 text-center font-mono text-micro leading-3.5 text-text-muted"
        >
          {{ commitCount }}
        </span>
      </button>
    </div>

    <div v-else class="rail-body page-scroll min-h-0 flex-1 overflow-x-hidden pb-16">
      <TaskRailIdentity :row="row" />
      <TaskRailGroup label="Context" glyph="context">
        <ContextSizeGroup :task="task" />
      </TaskRailGroup>
      <TaskRailGroup v-show="showsFill" label="Window" glyph="context">
        <div class="flex items-center justify-between gap-2">
          <ContextFillBadge :subject="fillSubject" />
          <span class="text-caption text-text-subtle">last chat turn</span>
        </div>
      </TaskRailGroup>
      <TaskRailGroup v-show="showsGit" label="Git" glyph="git">
        <template #aside>{{ commitCount || '' }}</template>
        <TaskBranchPanel :task-id="task.id" :signature="signature" :delivery-failure="task.pullRequestFailure" />
        <CommitReferenceRail
          v-if="commitCount"
          :key="task.id"
          :references="selectedTaskCommitReferences"
          :class="{ 'mt-2.5 border-t border-border pt-2.5': branches.of(task.id) }"
        />
      </TaskRailGroup>
    </div>
  </aside>
</template>

<style scoped>
@supports not selector(::-webkit-scrollbar) {
  .rail-body {
    scrollbar-width: thin;
    scrollbar-color: var(--color-border-strong) transparent;
  }
}
</style>
