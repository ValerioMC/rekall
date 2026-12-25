<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { storeToRefs } from 'pinia'
import AppCheckbox from '@/components/ui/AppCheckbox.vue'
import { tokensOf } from '@/features/context/model/context'
import { formatCount } from '@/features/principles/lib/principle-copy'
import { generalOf, setsOf, withoutGeneral } from '@/features/principles/lib/principle-library'
import type { PrincipleLanguage, PrincipleSet } from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { useProjectPrinciplesStore } from '@/features/principles/store/projectPrinciples.store'
import { useToastStore } from '@/stores/toast.store'
import type { PrincipleSetId, ProjectId } from '@/model/branded'

const WITHOUT_PRINCIPLES = 'The project was created without principles. Choose them in its Principles tab.'

const chosen = defineModel<readonly PrincipleSetId[]>({ required: true })

const libraryStore = usePrincipleLibraryStore()
const projectStore = useProjectPrinciplesStore()
const toast = useToastStore()
const { languages } = storeToRefs(libraryStore)

const general = computed(() => generalOf(languages.value))
const specific = computed(() => withoutGeneral(languages.value))
const taken = computed(() => languages.value.flatMap(setsOf).filter((set) => chosen.value.includes(set.id)))
const count = computed(() => taken.value.reduce((sum, set) => sum + set.principles.length, 0))
const tokens = computed(() =>
  tokensOf(taken.value.flatMap((set) => set.principles).reduce((sum, principle) => sum + principle.bodyMarkdown.length, 0))
)

function has(set: PrincipleSet): boolean {
  return chosen.value.includes(set.id)
}

let generalSettled = false

function chooseGeneral(set: PrincipleSet, on: boolean): void {
  generalSettled = true
  const others = chosen.value.filter((id) => id !== set.id)
  chosen.value = on ? [set.id, ...others] : others
}

function proposeGeneral(set: PrincipleSet | null): void {
  if (generalSettled || !set || set.principles.length === 0) return
  chooseGeneral(set, true)
}

function choose(entry: PrincipleLanguage, set: PrincipleSet, on: boolean): void {
  if (on) {
    chosen.value = [...chosen.value, set.id]
    return
  }
  const dropped = new Set(set.id === entry.language.id ? setsOf(entry).map((member) => member.id) : [set.id])
  chosen.value = chosen.value.filter((id) => !dropped.has(id))
}

async function apply(projectId: ProjectId): Promise<void> {
  if (chosen.value.length === 0) return
  try {
    await projectStore.replaceAdoption(projectId, { setIds: chosen.value, principleIds: [], leftOutIds: [] })
  } catch {
    toast.notifyError(new Error(WITHOUT_PRINCIPLES))
  }
}

watch(general, proposeGeneral, { immediate: true })

onMounted(() => {
  void libraryStore.load().catch(() => undefined)
})

defineExpose({ apply })
</script>

<template>
  <fieldset v-if="languages.length > 0" class="mb-5 mt-4" data-testid="new-project-principles">
    <legend class="mb-1.5 eyebrow text-caption">
      {{ general ? 'Principles' : 'Built with' }}
      <span class="font-normal normal-case tracking-normal text-text-subtle">(optional, can change later)</span>
    </legend>
    <div v-if="general" class="rounded-control border bg-surface" :class="has(general) ? 'border-border-field' : 'border-border'">
      <AppCheckbox
        neutral
        class="row w-full px-3 py-2.5"
        :model-value="has(general)"
        :label="general.name"
        described-by="new-project-general-reach"
        :data-testid="`new-project-set-${general.id}`"
        @update:model-value="chooseGeneral(general, $event)"
      >
        <template #label>
          <span class="font-medium">{{ general.name }}</span>
          <small class="ml-auto text-caption tabular-nums text-text-subtle">
            {{ general.principles.length }} {{ general.principles.length === 1 ? 'principle' : 'principles' }}
          </small>
        </template>
      </AppCheckbox>
      <p id="new-project-general-reach" class="-mt-1 pb-2.5 pl-9.5 pr-3 text-caption text-text-subtle">
        For any application, whatever it is built with.
      </p>
    </div>
    <p v-if="general && specific.length > 0" class="mb-1.5 mt-3.5 eyebrow text-caption">Built with</p>
    <div class="flex flex-col gap-1.5">
      <div
        v-for="entry in specific"
        :key="entry.language.id"
        class="rounded-control border bg-surface"
        :class="has(entry.language) ? 'border-border-field' : 'border-border'"
      >
        <AppCheckbox
          neutral
          class="row w-full px-3 py-2.5"
          :model-value="has(entry.language)"
          :label="entry.language.name"
          :data-testid="`new-project-set-${entry.language.id}`"
          @update:model-value="choose(entry, entry.language, $event)"
        >
          <template #label>
            <span class="font-medium">{{ entry.language.name }}</span>
            <small class="ml-auto text-caption tabular-nums text-text-subtle">
              {{ entry.language.principles.length }} {{ entry.language.principles.length === 1 ? 'principle' : 'principles' }}
            </small>
          </template>
        </AppCheckbox>
        <Transition name="disclosure">
          <ul v-if="has(entry.language) && entry.frameworks.length > 0" class="pb-2.5 pl-6 pr-3">
            <li v-for="framework in entry.frameworks" :key="framework.id" class="framework">
              <AppCheckbox
                neutral
                class="row w-full py-1"
                :model-value="has(framework)"
                :label="framework.name"
                :data-testid="`new-project-set-${framework.id}`"
                @update:model-value="choose(entry, framework, $event)"
              >
                <template #label>
                  <span class="text-small" :class="has(framework) ? 'text-text' : 'text-text-muted'">{{ framework.name }}</span>
                  <small class="ml-auto text-caption tabular-nums text-text-subtle">
                    {{ framework.principles.length }} {{ framework.principles.length === 1 ? 'principle' : 'principles' }}
                  </small>
                </template>
              </AppCheckbox>
            </li>
          </ul>
        </Transition>
      </div>
    </div>
    <p v-if="taken.length > 0" class="mt-2 text-small tabular-nums text-text" data-testid="new-project-sum">
      Sessions of this project will receive {{ formatCount(count) }} {{ count === 1 ? 'principle' : 'principles' }}, about
      {{ formatCount(tokens) }} tokens each.
    </p>
  </fieldset>
</template>

<style scoped>
.row {
  display: flex;
}

.framework {
  position: relative;
  padding-left: 20px;
}

.framework::before {
  content: '';
  position: absolute;
  left: 0;
  top: -4px;
  width: 12px;
  height: 17px;
  border-bottom: 1px solid var(--color-border-field);
  border-left: 1px solid var(--color-border-field);
  border-bottom-left-radius: var(--radius-control);
}
</style>
