<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { identityHue } from '@/common/identity'
import CompanyMark from '@/components/ui/CompanyMark.vue'
import { plural } from '@/features/connection/lib/connection-impact'
import type { ProjectCompanyGroup } from '@/features/catalog/lib/project-groups'

/** A company band header over its projects: identity rail, fold toggle, company link, project count and rolled-up signals. */
const props = defineProps<{
  group: ProjectCompanyGroup
  open: boolean
}>()

defineEmits<{ toggle: [] }>()

const hue = computed(() => identityHue(props.group.company.id))
</script>

<template>
  <div
    role="row"
    class="relative flex min-h-9 items-center bg-surface-raised px-3 py-1.5 transition-[border-color] duration-(--motion-quick)"
    :class="open && 'border-b'"
    :style="open ? { borderBottomColor: hue.line } : undefined"
    data-testid="company-band-header"
    :data-company-id="group.company.id"
    :data-identity-index="hue.index"
  >
    <span
      class="pointer-events-none absolute inset-y-0 left-0 w-0.5"
      :style="{ backgroundColor: hue.base }"
      aria-hidden="true"
      data-testid="company-band-rail"
    />

    <div role="rowheader" class="flex min-w-0 flex-1 items-center gap-2">
      <button
        type="button"
        class="focus-ring grid size-6 shrink-0 place-items-center rounded-key text-text-subtle transition-colors duration-(--motion-quick) hover:bg-surface-hover hover:text-text"
        :aria-expanded="open"
        :aria-label="`${open ? 'Collapse' : 'Expand'} ${group.company.name}`"
        data-testid="company-band-toggle"
        @click="$emit('toggle')"
      >
        <svg
          class="size-3 transition-transform duration-(--motion-quick)"
          :class="open && 'rotate-90'"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path d="m6.5 4 4 4-4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>

      <CompanyMark
        class="shrink-0"
        :company-id="group.company.id"
        :name="group.company.name"
        :image-version="group.company.logoImageVersion"
        :size="20"
      />

      <RouterLink
        :to="{ name: 'companies', params: { id: group.company.id } }"
        :title="group.company.name"
        class="focus-ring min-w-0 truncate rounded-key text-body font-semibold text-text underline-offset-2 hover:underline"
        data-testid="company-band-link"
      >
        {{ group.company.name }}
      </RouterLink>

      <span class="shrink-0 text-caption tabular-nums text-text-subtle" data-testid="company-band-count">
        {{ plural(group.projectCount, 'project') }}
      </span>

      <span class="ml-auto flex shrink-0 items-center gap-2.5">
        <span
          v-if="group.sessionAtWork"
          class="inline-flex items-center gap-1.5 rounded-full border border-session/30 bg-canvas px-2 py-0.5 text-caption font-medium text-session-strong"
          title="A session is working"
          data-testid="company-band-session"
        >
          <span class="session-orb size-2 shrink-0 rounded-full bg-session" aria-hidden="true" data-testid="company-band-session-orb" />
          <span>Live session</span>
        </span>

        <span
          v-if="group.reviewing > 0"
          class="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-caption font-semibold tabular-nums text-accent-strong"
          :title="`${group.reviewing} to review`"
          data-testid="company-band-reviewing"
        >
          {{ group.reviewing }} to review
        </span>
      </span>
    </div>
  </div>
</template>
