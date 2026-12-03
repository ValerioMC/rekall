<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import AnchorChip from '@/components/ui/AnchorChip.vue'
import AppButton from '@/components/ui/AppButton.vue'
import PaneBlock from '@/components/ui/PaneBlock.vue'
import PaneHeadline from '@/components/ui/PaneHeadline.vue'
import TokenCount from '@/components/ui/TokenCount.vue'
import { formatDuration } from '@/common/format/duration'
import { dayProjects, totalSeconds } from '@/features/time/lib/day-shares'
import { LEDGER_COLUMNS } from '@/features/time/lib/report-ledger-columns'
import { useTokenUsageStore } from '@/features/tokens/store/tokenUsage.store'
import { useConsoleStore } from '@/stores/console.store'
import type { DateTransitionName } from '@/features/time/lib/date-transition'
import type { DaySummaryRow } from '@/features/time/lib/day-summary'
import type { ProjectId } from '@/model/branded'

/** One day in the pane: what each project and task took, with the ways to the days around it. */
const props = withDefaults(
  defineProps<{
    title: string
    dayKey: string
    transitionName?: DateTransitionName
    rows: readonly DaySummaryRow[]
    hueOf: (row: DaySummaryRow) => string
  }>(),
  { transitionName: 'route-pane' }
)

defineEmits<{ previous: []; next: []; week: [] }>()

const store = useConsoleStore()
const tokenUsage = useTokenUsageStore()
const projects = computed(() => dayProjects(props.rows))
</script>

<template>
  <PaneHeadline :title="title">
    <b class="font-semibold text-text" data-testid="day-total">{{ formatDuration(totalSeconds(rows)) }}</b> tracked
    <template #actions>
      <AppButton variant="ghost" data-testid="day-previous" @click="$emit('previous')">Previous day</AppButton>
      <AppButton variant="ghost" data-testid="day-next" @click="$emit('next')">Next day</AppButton>
      <AppButton data-testid="day-week" @click="$emit('week')">Whole week</AppButton>
    </template>
  </PaneHeadline>

  <div class="overflow-x-clip">
    <Transition :name="transitionName" @leave="(_element, done) => done()">
      <PaneBlock :key="dayKey" data-testid="day-pane">
        <p v-if="!rows.length" class="px-5 py-9 text-center text-text-subtle">Nothing tracked this day.</p>
        <section v-for="project in projects" :key="project.id" class="border-b border-border last:border-b-0">
          <header class="min-h-(--spacing-row) border-b border-border bg-surface-raised font-semibold text-text" :class="LEDGER_COLUMNS">
            <span class="size-2 justify-self-center rounded-full" :style="{ background: hueOf(project.rows[0]!) }" aria-hidden="true" />
            <h2 class="col-span-2 truncate">{{ project.title }}</h2>
            <span class="@max-[820px]:hidden">
              <TokenCount v-if="project.rows[0]!.projectId" :totals="tokenUsage.ofProject(project.id as ProjectId, store.tasks)" :hue-of="project.id" />
            </span>
            <span class="justify-self-end tabular-nums">{{ formatDuration(project.seconds) }}</span>
          </header>
          <div
            v-for="row in project.rows"
            :key="row.taskId"
            class="relative min-h-(--spacing-row) border-b border-border transition-colors duration-(--motion-quick) last:border-b-0 hover:bg-surface-raised"
            :class="LEDGER_COLUMNS"
            data-testid="day-task"
          >
            <span />
            <span class="flex min-w-0"><AnchorChip class="relative z-10" :anchor="row.anchor" /></span>
            <span class="flex min-w-0 items-center gap-2">
              <RouterLink :to="`/task/${row.taskId}`" class="focus-ring truncate text-text after:absolute after:inset-0">{{ row.taskTitle }}</RouterLink>
              <span v-if="row.isRunning" class="shrink-0 text-caption text-session-strong">running</span>
            </span>
            <span class="@max-[820px]:hidden" />
            <span class="justify-self-end tabular-nums text-text">{{ formatDuration(row.totalSeconds) }}</span>
          </div>
        </section>
      </PaneBlock>
    </Transition>
  </div>
</template>
