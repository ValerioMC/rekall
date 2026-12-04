<script setup lang="ts">
import { ref } from 'vue'
import SkillChip from '@/features/skills/components/SkillChip.vue'
import SkillGlyph from '@/features/skills/components/SkillGlyph.vue'
import SkillPicker from '@/features/skills/components/SkillPicker.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppInput from '@/components/ui/AppInput.vue'
import type { SkillAssignment } from '@/features/skills/model/skill-assignment'

/**
 * The line at the foot of the checklist that names a new step, which starts as a draft. The
 * spark beside it picks the skills the step starts with; they show as chips under the line. The
 * session toggle makes the step open a fresh Claude session instead of joining the running one.
 */
const title = defineModel<string>({ required: true })
const skills = defineModel<readonly SkillAssignment[]>('skills', { default: () => [] })
const newSession = defineModel<boolean>('newSession', { default: false })

defineEmits<{ submit: [] }>()

const picking = ref(false)
const editing = ref<string | null>(null)
const pickButton = ref<HTMLElement | null>(null)

function remove(name: string): void {
  skills.value = skills.value.filter((candidate) => candidate.name !== name)
}

function editArguments(name: string): void {
  editing.value = name
  picking.value = true
}

function toggleCatalogue(): void {
  editing.value = null
  picking.value = !picking.value
}
</script>

<template>
  <form class="shrink-0 border-t border-border bg-surface px-5 py-3" @submit.prevent="$emit('submit')">
    <div class="flex items-center gap-2">
      <span
        class="grid size-[22px] shrink-0 place-items-center rounded-full border border-dashed border-border-strong text-text-subtle"
        aria-hidden="true"
      >
        <svg class="size-3" viewBox="0 0 12 12" fill="none">
          <path d="M6 2.4v7.2M2.4 6h7.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
        </svg>
      </span>
      <AppInput
        id="new-step"
        v-model="title"
        class="min-w-0 flex-1"
        placeholder="Name the next step. It starts as a draft."
        data-testid="new-step"
      />
    </div>
    <div class="mt-2 flex items-center gap-2 pl-[30px]">
      <button
        ref="pickButton"
        type="button"
        class="focus-ring inline-flex h-8 shrink-0 items-center gap-1 rounded-key border px-2 text-caption transition-colors"
        :class="
          skills.length
            ? 'border-anchor-line bg-anchor-soft text-anchor'
            : 'border-border-strong text-text-muted hover:border-anchor hover:text-anchor'
        "
        :aria-expanded="picking"
        aria-haspopup="dialog"
        aria-label="Choose skills for the new step"
        data-testid="new-step-skills"
        @click="toggleCatalogue"
      >
        <SkillGlyph :size="12" />
        <span v-if="skills.length" class="tabular-nums">{{ skills.length }}</span>
      </button>
      <button
        type="button"
        class="focus-ring inline-flex h-8 shrink-0 items-center rounded-key border px-2 text-caption transition-colors"
        :class="
          newSession
            ? 'border-anchor-line bg-anchor-soft text-anchor'
            : 'border-border-strong text-text-muted hover:border-anchor hover:text-anchor'
        "
        :aria-pressed="newSession"
        aria-label="Open a new session on the new step"
        data-testid="new-step-session"
        @click="newSession = !newSession"
      >
        New session
      </button>
      <AppButton class="ml-auto" variant="secondary" size="sm" type="submit" :disabled="!title.trim()" data-testid="add-step">
        Add draft
      </AppButton>
    </div>
    <div
      v-if="skills.length"
      class="mt-2 flex flex-wrap gap-1.5 pl-[30px]"
      data-testid="new-step-skill-chips"
    >
      <SkillChip
        v-for="skill in skills"
        :key="skill.name"
        :name="skill.name"
        :arguments="skill.arguments"
        origin="step"
        editable
        @edit="editArguments(skill.name)"
        @remove="remove(skill.name)"
      />
    </div>
    <SkillPicker
      v-if="picking && pickButton"
      :model-value="skills"
      :anchor="pickButton"
      :focus-name="editing"
      title="Skills for the new step"
      @update:model-value="skills = $event"
      @close="picking = false"
    />
  </form>
</template>
