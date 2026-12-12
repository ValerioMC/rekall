<script setup lang="ts">
import AppButton from '@/components/ui/AppButton.vue'
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import CopyGlyph from '@/components/ui/CopyGlyph.vue'
import { rkPlanCommand } from '@/common/format/rk-command'
import { isDeveloperProfileConfigured } from '@/features/settings/model/developer-profile'
import { useDeveloperProfileStore } from '@/features/settings/store/developerProfile.store'
import { useToastStore } from '@/stores/toast.store'

/** What a task with no steps shows: how Claude plans it, and the one command to plan it from a session you already have. */
const props = defineProps<{ anchor: string }>()

defineEmits<{ 'draft-first': [] }>()

const COPIED_FEEDBACK_MS = 1400

const copied = ref(false)
const profileStore = useDeveloperProfileStore()
const { profile } = storeToRefs(profileStore)
const toast = useToastStore()
const offersProfile = computed<boolean>(() => profileStore.loaded && !isDeveloperProfileConfigured(profile.value))
const planLine = computed(() => rkPlanCommand(props.anchor))

onMounted(() => void profileStore.ensureLoaded().catch(toast.notifyError))

async function copyPlan(): Promise<void> {
  await navigator.clipboard?.writeText(planLine.value)
  copied.value = true
  setTimeout(() => (copied.value = false), COPIED_FEEDBACK_MS)
}
</script>

<template>
  <div class="max-w-[560px] py-4">
    <h3 class="mb-1.5 text-heading font-semibold leading-tight tracking-[-0.02em] text-text">
      Plan this task
    </h3>
    <p class="text-body leading-relaxed text-text-muted">
      Choose <strong class="font-medium text-text">Plan here</strong> in the arrow of
      <strong class="font-medium text-text">Run here</strong> to turn the description into steps. The session reads
      the description, the project's pages, your developer profile and the code, and lays open steps on the plan,
      each with an explanation for you and a brief for the session that works it. Rekall adds routes only when a
      result changes what happens next. It builds nothing itself.
    </p>
    <p class="mt-3 text-small leading-relaxed text-text-muted">
      Steps you draft by hand, or ask a session to draft, wait on the Drafts shelf until you promote them.
    </p>

    <h4 class="mt-6 mb-1 text-small font-medium text-text">Already in a session?</h4>
    <p class="text-small leading-relaxed text-text-muted">Copy this command to plan the same task there.</p>
    <button
      class="anchor-chip focus-ring mt-2 inline-flex items-center gap-2 px-2.5 py-1 text-caption transition-colors hover:border-anchor"
      :class="copied && 'flash'"
      :title="copied ? 'Copied' : `Copy ${planLine}`"
      data-testid="copy-plan-command"
      @click="copyPlan"
    >
      <span class="opacity-80">/rk</span>
      <span>{{ anchor }} plan</span>
      <CopyGlyph :copied="copied" />
    </button>

    <p v-if="offersProfile" class="mt-4 text-caption text-text-subtle" data-testid="empty-plan-profile">
      No developer profile yet, so the explanations are written for an experienced engineer.
      <RouterLink
        to="/settings/profile"
        class="focus-ring rounded-key text-text-muted underline decoration-border underline-offset-3 hover:text-text hover:decoration-text-subtle"
      >Set your developer profile</RouterLink>
    </p>
    <AppButton
      variant="secondary"
      class="mt-5"
      data-testid="write-first-step"
      @click="$emit('draft-first')"
    >
      Draft the first step
    </AppButton>
  </div>
</template>
