<script setup lang="ts">
import { ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import type { PrincipleSet, PrincipleView } from '@/features/principles/model/principles'
import type { PrincipleId, PrincipleSetId } from '@/model/branded'

const props = defineProps<{
  projectTitle: string
  sets: readonly PrincipleSet[]
  adoptedSetIds: readonly PrincipleSetId[]
  pickedPrincipleIds: readonly PrincipleId[]
  ownPrinciples: readonly PrincipleView[]
  selectedOwnId: PrincipleId | null
  savingChoice: boolean
}>()

const emit = defineEmits<{
  toggleSet: [setId: PrincipleSetId, adopt: boolean]
  togglePrinciple: [principleId: PrincipleId, pick: boolean]
  newOwn: []
  selectOwn: [principleId: PrincipleId]
}>()

const expanded = ref<Set<PrincipleSetId>>(new Set())

watch(
  [() => props.sets, () => props.adoptedSetIds, () => props.pickedPrincipleIds],
  () => {
    const next = new Set(expanded.value)
    for (const set of props.sets) {
      const inUse =
        props.adoptedSetIds.includes(set.id) ||
        set.principles.some((principle) => props.pickedPrincipleIds.includes(principle.id))
      if (inUse) next.add(set.id)
    }
    expanded.value = next
  },
  { immediate: true }
)

function isAdopted(setId: PrincipleSetId): boolean {
  return props.adoptedSetIds.includes(setId)
}

function isPicked(principleId: PrincipleId): boolean {
  return props.pickedPrincipleIds.includes(principleId)
}

function isExpanded(setId: PrincipleSetId): boolean {
  return expanded.value.has(setId)
}

function toggleExpand(setId: PrincipleSetId): void {
  const next = new Set(expanded.value)
  if (next.has(setId)) next.delete(setId)
  else next.add(setId)
  expanded.value = next
}

function setStatus(set: PrincipleSet): string {
  if (isAdopted(set.id)) return 'Adopted whole'
  const pickedCount = set.principles.filter((principle) => isPicked(principle.id)).length
  if (pickedCount > 0) return `${pickedCount} of ${set.principles.length} picked`
  const count = set.principles.length
  return `${count} ${count === 1 ? 'principle' : 'principles'}`
}

function setInUse(set: PrincipleSet): boolean {
  return isAdopted(set.id) || set.principles.some((principle) => isPicked(principle.id))
}
</script>

<template>
  <nav
    class="flex w-72 shrink-0 flex-col border-r border-border bg-surface @max-[52rem]/project-principles:w-60 @max-[42rem]/project-principles:max-h-[45%] @max-[42rem]/project-principles:w-full @max-[42rem]/project-principles:border-b @max-[42rem]/project-principles:border-r-0"
    aria-label="Choose principles"
  >
    <div class="flex items-center justify-between gap-2 px-4 pb-2 pt-3.5">
      <h2 class="text-caption font-semibold uppercase tracking-wide text-text-subtle">From the library</h2>
      <RouterLink
        to="/principles"
        class="focus-ring rounded-key text-caption font-medium text-accent hover:underline"
        data-testid="project-principles-open-library"
      >
        Open library
      </RouterLink>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
      <div v-if="sets.length > 0" class="space-y-2">
        <div
          v-for="set in sets"
          :key="set.id"
          class="rounded-control border transition-colors duration-(--motion-quick)"
          :class="setInUse(set) ? 'border-accent/40 bg-canvas' : 'border-border bg-canvas'"
          :data-testid="`choice-set-${set.id}`"
        >
          <div class="flex items-center gap-2 px-2.5 py-2.5">
            <button
              type="button"
              class="focus-ring flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
              :aria-expanded="isExpanded(set.id)"
              :data-testid="`choice-expand-${set.id}`"
              @click="toggleExpand(set.id)"
            >
              <svg
                class="size-3.5 shrink-0 text-text-subtle transition-transform duration-(--motion-quick) ease-out"
                :class="isExpanded(set.id) ? 'rotate-90' : ''"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M9 6l6 6-6 6" />
              </svg>
              <span class="min-w-0 flex-1">
                <span class="block truncate text-body font-semibold text-text">{{ set.name }}</span>
                <span class="block text-caption text-text-subtle">{{ setStatus(set) }}</span>
              </span>
            </button>

            <div class="flex shrink-0 items-center gap-1.5">
              <span class="text-caption text-text-subtle">Adopt</span>
              <AppSwitch
                :model-value="isAdopted(set.id)"
                :label="`Adopt ${set.name}`"
                :class="savingChoice && 'pointer-events-none opacity-60'"
                :data-testid="`adopt-set-${set.id}`"
                @update:model-value="emit('toggleSet', set.id, $event)"
              />
            </div>
          </div>

          <div
            v-if="isExpanded(set.id) && set.principles.length > 0"
            class="space-y-1.5 border-t border-border px-3 py-2.5"
          >
            <div
              v-for="principle in set.principles"
              :key="principle.id"
              :title="isAdopted(set.id) ? 'Included with the adopted set. Leave the set to pick individual principles.' : undefined"
            >
              <AppCheckbox
                :model-value="isAdopted(set.id) || isPicked(principle.id)"
                :label="principle.title"
                :disabled="isAdopted(set.id) || savingChoice"
                :data-testid="`pick-principle-${principle.id}`"
                @update:model-value="emit('togglePrinciple', principle.id, $event)"
              />
            </div>
          </div>
        </div>
      </div>

      <p v-else class="px-1 py-2 text-small text-text-muted" data-testid="project-principles-empty-library">
        No sets in the library yet.
        <RouterLink to="/principles" class="focus-ring rounded-key text-accent hover:underline">
          Write one in the library
        </RouterLink>
      </p>

      <div class="mt-5 flex items-center justify-between gap-2 px-1 pb-2">
        <h2 class="truncate text-caption font-semibold uppercase tracking-wide text-text-subtle">
          {{ projectTitle }}’s own
        </h2>
        <AppButton
          size="sm"
          variant="secondary"
          aria-label="New own principle"
          title="New own principle"
          data-testid="project-new-own-principle"
          @click="emit('newOwn')"
        >
          <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          New
        </AppButton>
      </div>

      <div v-if="ownPrinciples.length > 0" class="space-y-1">
        <button
          v-for="own in ownPrinciples"
          :key="own.id"
          type="button"
          class="focus-ring flat-control-feedback block w-full cursor-pointer truncate rounded-control px-2.5 py-2 text-left text-small transition-colors duration-(--motion-quick)"
          :class="
            selectedOwnId === own.id
              ? 'bg-accent-soft font-medium text-accent-strong'
              : 'text-text-muted hover:bg-surface-hover hover:text-text'
          "
          :data-testid="`own-principle-rail-${own.id}`"
          @click="emit('selectOwn', own.id)"
        >
          {{ own.title }}
        </button>
      </div>
      <p v-else class="px-1 text-small text-text-subtle">
        Rules only {{ projectTitle }} follows.
      </p>
    </div>
  </nav>
</template>
