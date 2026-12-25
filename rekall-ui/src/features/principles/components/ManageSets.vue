<script setup lang="ts">
import { ref } from 'vue'
import SetDeleteDialog from './SetDeleteDialog.vue'
import SetRow from './SetRow.vue'
import PrincipleSetDialog from './PrincipleSetDialog.vue'
import AppButton from '@/components/ui/AppButton.vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { withoutGeneral } from '@/features/principles/lib/principle-library'
import type { PrincipleLanguage, PrincipleSet } from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import type { PrincipleSetId } from '@/model/branded'

const props = defineProps<{ languages: readonly PrincipleLanguage[] }>()

const store = usePrincipleLibraryStore()
const { run } = useAsyncAction()
const form = ref<{ readonly existing: PrincipleSet | null; readonly parent: PrincipleSet | null } | null>(null)
const deleting = ref<PrincipleSet | null>(null)

function destinations(set: PrincipleSet): PrincipleSet[] {
  return withoutGeneral(props.languages)
    .map((entry) => entry.language)
    .filter((language) => language.id !== set.id && language.id !== set.parentId)
}

async function moveUnder(set: PrincipleSet, parentId: PrincipleSetId | null): Promise<void> {
  const under = parentId ? store.setById(parentId)?.name : null
  await run(() => store.moveSet(set.id, parentId), under ? `${set.name} moved under ${under}.` : `${set.name} is a language of its own.`)
}
</script>

<template>
  <section class="overflow-hidden rounded-card border border-border bg-surface" aria-label="Places">
    <header class="flex items-start justify-between gap-2.5 border-b border-border-strong px-5 py-4">
      <h3 class="text-title font-semibold text-text">Places</h3>
      <AppButton size="sm" variant="primary" data-testid="manage-new-language" @click="form = { existing: null, parent: null }">
        <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        New language
      </AppButton>
    </header>
    <ul>
      <li v-for="entry in languages" :key="entry.language.id">
        <SetRow
          :set="entry.language"
          :frameworks="entry.frameworks"
          :destinations="destinations(entry.language)"
          @new-framework="form = { existing: null, parent: entry.language }"
          @edit="form = { existing: entry.language, parent: null }"
          @move="moveUnder(entry.language, $event)"
          @delete="deleting = entry.language"
        />
        <ul>
          <li v-for="(framework, index) in entry.frameworks" :key="framework.id">
            <SetRow
              :set="framework"
              :destinations="destinations(framework)"
              :last="index === entry.frameworks.length - 1"
              @edit="form = { existing: framework, parent: null }"
              @move="moveUnder(framework, $event)"
              @delete="deleting = framework"
            />
          </li>
        </ul>
      </li>
    </ul>
    <p v-if="withoutGeneral(languages).length === 0" class="border-t border-border px-3.5 py-3 text-small text-text-subtle">No language yet.</p>

    <Teleport to="body">
      <Transition name="dialog">
        <PrincipleSetDialog v-if="form" :existing="form.existing" :parent="form.parent" @cancel="form = null" @saved="form = null" />
      </Transition>
    </Teleport>
    <Teleport to="body">
      <Transition name="dialog">
        <SetDeleteDialog v-if="deleting" :set="deleting" @close="deleting = null" />
      </Transition>
    </Teleport>
  </section>
</template>
