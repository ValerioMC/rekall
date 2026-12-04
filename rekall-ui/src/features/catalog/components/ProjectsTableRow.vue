<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import AnchorChip from '@/components/ui/AnchorChip.vue'
import CompanyMark from '@/components/ui/CompanyMark.vue'
import ProjectMark from '@/components/ui/ProjectMark.vue'
import ProjectCompositionBar from '@/features/catalog/components/ProjectCompositionBar.vue'
import { formatDuration } from '@/common/format/duration'
import { relativeTime } from '@/common/format/relative-time'
import { formatTokens } from '@/common/format/token-count'
import { ALL_PROJECTS_COLUMNS, COMPANY_PROJECTS_COLUMNS } from '@/features/catalog/lib/project-table-columns'
import { PROJECT_STATUS_LABEL } from '@/features/catalog/model/project-status'
import type { ProjectFigures } from '@/features/catalog/model/project-figures'

/** One project of a table. The row opens its summary; the anchor and the delete key sit above that. */
const props = withDefaults(
  defineProps<{
    figures: ProjectFigures
    /** Under one company the row shows the anchor where the company would be, and no delete key. */
    ofOneCompany: boolean
    /** Inside a company band on All projects, column 2 shows the anchor while the band header owns the company. */
    grouped?: boolean
    companyLogoVersion?: string | null
    showStatus: boolean
  }>(),
  { grouped: false, companyLogoVersion: null }
)

defineEmits<{ delete: [] }>()

const project = computed(() => props.figures.project)
const showAnchor = computed(() => props.ofOneCompany || props.grouped)
const columns = computed(() => (props.ofOneCompany ? COMPANY_PROJECTS_COLUMNS : ALL_PROJECTS_COLUMNS))
const titleTone = computed(() => {
  if (project.value.status === 'ARCHIVED') return 'text-filed'
  if (project.value.status === 'PAUSED' || project.value.status === 'DONE') return 'text-text-muted'
  return 'text-text'
})
const statusCaption = computed(() =>
  props.showStatus && project.value.status !== 'ACTIVE' ? PROJECT_STATUS_LABEL[project.value.status] : ''
)
const rowAriaLabel = computed(() => {
  const parts = [`Open ${project.value.title}`]
  if (!showAnchor.value) parts.push(project.value.companyName)
  if (props.figures.reviewing > 0) parts.push(`${props.figures.reviewing} to review`)
  if (props.figures.sessionAtWork) parts.push('session working')
  return parts.join(', ')
})
</script>

<template>
  <div
    role="row"
    class="group/row relative min-h-(--spacing-row) border-b border-border bg-surface py-1 transition-colors duration-(--motion-quick) last:border-b-0 focus-within:bg-surface-raised hover:bg-surface-raised"
    :class="columns"
    data-testid="project-row"
    :data-status="project.status"
  >
    <span role="cell" class="flex min-w-0 items-center gap-2">
      <RouterLink
        :to="{ name: 'project-summary', params: { id: project.id } }"
        class="focus-ring-inset absolute inset-0"
        :aria-label="rowAriaLabel"
        data-testid="project-link"
      />
      <ProjectMark class="pointer-events-none shrink-0" :project-id="project.id" :icon="project.icon" :image-version="project.iconImageVersion" :size="20" />
      <span class="pointer-events-none flex min-w-0 flex-1 flex-col">
        <span class="flex min-w-0 items-center gap-1.5">
          <span class="min-w-0 truncate font-medium" :class="titleTone" :title="project.title" data-testid="project-title">{{ project.title }}</span>
          <span
            v-if="figures.sessionAtWork"
            class="session-orb size-2 shrink-0 rounded-full bg-session"
            title="A session is working"
            data-testid="project-session"
          >
            <span class="sr-only">A session is working</span>
          </span>
        </span>
        <span
          v-if="statusCaption || !showAnchor"
          class="min-w-0 truncate text-caption text-text-subtle"
          :class="!statusCaption && 'hidden @max-[820px]:block'"
          :title="project.companyName"
          data-testid="project-caption"
        >
          <span v-if="statusCaption" data-testid="project-status">{{ statusCaption }}</span>
          <template v-if="!showAnchor">
            <span v-if="statusCaption" class="hidden @max-[820px]:inline"> · </span>
            <span class="hidden @max-[820px]:inline" data-testid="project-company-caption">{{ project.companyName }}</span>
          </template>
        </span>
      </span>
    </span>
    <span v-if="showAnchor" role="cell" class="pointer-events-none flex min-w-0 @max-[820px]:hidden">
      <AnchorChip class="pointer-events-auto relative" :anchor="project.anchor" />
    </span>
    <span v-else role="cell" class="pointer-events-none flex min-w-0 items-center gap-1.5 text-text-muted @max-[820px]:hidden" data-testid="project-company">
      <CompanyMark class="shrink-0" :company-id="project.companyId" :name="project.companyName" :image-version="companyLogoVersion" :size="16" />
      <span class="min-w-0 truncate" :title="project.companyName">{{ project.companyName }}</span>
    </span>
    <span role="cell" class="pointer-events-none justify-self-end tabular-nums" data-testid="project-reviewing">
      <span
        v-if="figures.reviewing"
        class="inline-flex min-w-6 items-center justify-center rounded-full bg-accent-soft px-2 py-0.5 text-small font-semibold text-accent-strong"
        :title="`${figures.reviewing} to review`"
      >
        {{ figures.reviewing }}
      </span>
      <span v-else class="text-text-subtle">–</span>
    </span>
    <span
      role="cell"
      class="pointer-events-none justify-self-end tabular-nums"
      :class="figures.composition.active ? 'font-medium text-session-strong' : 'text-text-subtle'"
    >
      {{ figures.composition.active || '–' }}
    </span>
    <span role="cell" class="pointer-events-none justify-self-end tabular-nums @max-[820px]:hidden" :class="figures.composition.todo ? 'text-text' : 'text-text-subtle'">
      {{ figures.composition.todo || '–' }}
    </span>
    <span role="cell" class="pointer-events-none justify-self-end tabular-nums @max-[1060px]:hidden" :class="figures.composition.filed ? 'text-filed' : 'text-text-subtle'">
      {{ figures.composition.filed || '–' }}
    </span>
    <span role="cell" class="flex min-w-0 items-center">
      <ProjectCompositionBar class="pointer-events-auto relative" :composition="figures.composition" />
    </span>
    <span role="cell" class="pointer-events-none justify-self-end whitespace-nowrap tabular-nums @max-[820px]:hidden" :class="figures.weekSeconds ? 'text-text' : 'text-text-subtle'">
      {{ formatDuration(figures.weekSeconds) }}
    </span>
    <span role="cell" class="pointer-events-none justify-self-end whitespace-nowrap tabular-nums text-text-subtle @max-[1060px]:hidden">{{ formatTokens(figures.tokens) }}</span>
    <span role="cell" class="pointer-events-none min-w-0 justify-self-end truncate whitespace-nowrap text-text-subtle">{{ relativeTime(project.updatedAt) }}</span>
    <span v-if="!ofOneCompany" role="cell" class="flex justify-end">
      <button
        type="button"
        class="focus-ring relative grid size-7 place-items-center rounded-key text-text-subtle opacity-0 transition-[opacity,background-color,color] duration-(--motion-quick) hover:bg-danger-soft hover:text-danger focus-visible:opacity-100 group-focus-within/row:opacity-100 group-hover/row:opacity-100"
        :aria-label="`Delete ${project.title} (${project.companyName})`"
        data-testid="delete-project"
        @click="$emit('delete')"
      >
        <svg class="size-3.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5 5 13h6l.5-8.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    </span>
  </div>
</template>
