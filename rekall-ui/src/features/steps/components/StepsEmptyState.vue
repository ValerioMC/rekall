<script setup lang="ts">
import AppButton from '@/components/ui/AppButton.vue'
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import CopyGlyph from '@/components/ui/CopyGlyph.vue'
import { rkPlanCommand, rkPlanFlowCommand } from '@/common/format/rk-command'
import { isDeveloperProfileConfigured } from '@/features/settings/model/developer-profile'
import { useDeveloperProfileStore } from '@/features/settings/store/developerProfile.store'
import { useToastStore } from '@/stores/toast.store'

/** What a task with no steps shows: why a checklist helps, and the two ways to start one. */
const props = defineProps<{ anchor: string }>()

defineEmits<{ 'draft-first': [] }>()

type PlanChip = 'plan' | 'flow'

const GHOST_WIDTHS = [62, 45, 54]
const PLAN_CHIPS: readonly PlanChip[] = ['plan', 'flow']

const copied = ref<PlanChip | null>(null)
const profileStore = useDeveloperProfileStore()
const { profile } = storeToRefs(profileStore)
const toast = useToastStore()
const offersProfile = computed<boolean>(() => profileStore.loaded && !isDeveloperProfileConfigured(profile.value))

onMounted(() => void profileStore.ensureLoaded().catch(toast.notifyError))

function planLine(chip: PlanChip): string {
  return chip === 'flow' ? rkPlanFlowCommand(props.anchor) : rkPlanCommand(props.anchor)
}

async function copyPlan(chip: PlanChip): Promise<void> {
  await navigator.clipboard?.writeText(planLine(chip))
  copied.value = chip
  setTimeout(() => (copied.value = null), 1400)
}
</script>

<template>
  <div class="max-w-[560px] py-4">
    <div class="relative mb-7" aria-hidden="true">
      <span class="absolute bottom-[18px] left-[11px] top-[18px] w-px -translate-x-1/2 bg-border-strong" />
      <div v-for="width in GHOST_WIDTHS" :key="width" class="relative flex h-9 items-center pl-9">
        <span
          class="absolute left-0 top-1/2 size-[22px] -translate-y-1/2 rounded-full border border-dashed border-border-strong bg-canvas"
        />
        <span class="h-[7px] rounded-full bg-border" :style="{ width: `${width}%` }" />
      </div>
    </div>

    <h3 class="mb-1.5 text-heading font-semibold leading-tight tracking-[-0.02em] text-text">
      Nothing says what is left
    </h3>
    <p class="text-body leading-relaxed text-text-muted">
      The description says what the task is and the wrapup says what it became. Neither says which
      parts are finished, and reading that out of the two is guesswork. Break the work into steps,
      write the detail of each in markdown, and tick them as you review them: the next session opens
      on the ones still open, in full. A step starts as a draft, off the list, until you promote it.
    </p>
    <AppButton
      variant="secondary"
      class="mt-5"
      data-testid="write-first-step"
      @click="$emit('draft-first')"
    >
      Draft the first step
    </AppButton>

    <p class="mt-6 text-small leading-relaxed text-text-muted">
      Or have Claude plan them: <strong class="font-medium text-text">Plan here</strong> in the
      arrow of <strong class="font-medium text-text">Run here</strong> opens a session on it, or give this to one you have. It reads the description, the
      project's pages, your developer profile and the code, and lays open steps on the plan, each with an explanation
      for you and a brief for the session that works it. Review them, reword them or run them right away; it builds
      nothing itself. Steps you draft by hand, or ask a session to draft, wait on the Drafts shelf until you promote them.
      When what a step finds decides what comes next (tests that can fail, a review that can reject),
      <strong class="font-medium text-text">Plan a flow</strong> has it plan the steps and the routes between them instead.
    </p>
    <p v-if="offersProfile" class="mt-2 text-caption text-text-subtle" data-testid="empty-plan-profile">
      No developer profile yet, so the explanations are written for an experienced engineer.
      <RouterLink
        to="/settings/profile"
        class="focus-ring rounded-key text-text-muted underline decoration-border underline-offset-3 hover:text-text hover:decoration-text-subtle"
      >Set your developer profile</RouterLink>
    </p>
    <div class="mt-2 flex flex-wrap gap-2">
      <button
        v-for="chip in PLAN_CHIPS"
        :key="chip"
        class="anchor-chip focus-ring inline-flex items-center gap-2 px-2.5 py-1 text-caption transition-colors hover:border-anchor"
        :class="copied === chip && 'flash'"
        :title="copied === chip ? 'Copied' : `Copy ${planLine(chip)}`"
        :data-testid="chip === 'flow' ? 'copy-plan-flow-command' : 'copy-plan-command'"
        @click="copyPlan(chip)"
      >
        <span class="opacity-80">/rk</span>
        <span>{{ anchor }} {{ chip === 'flow' ? 'plan flow' : 'plan' }}</span>
        <CopyGlyph :copied="copied === chip" />
      </button>
    </div>
  </div>
</template>
