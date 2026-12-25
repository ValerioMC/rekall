<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import PopoverMenu, { type PopoverMenuEntry } from '@/components/ui/PopoverMenu.vue'
import { formatProjectList } from '@/features/principles/lib/principle-copy'
import type { PrincipleSet } from '@/features/principles/model/principles'
import { asPrincipleSetId, type PrincipleSetId } from '@/model/branded'

const OWN_LANGUAGE = 'own'

const props = withDefaults(
  defineProps<{
    set: PrincipleSet
    destinations: readonly PrincipleSet[]
    frameworks?: readonly PrincipleSet[]
    last?: boolean
  }>(),
  { frameworks: () => [], last: false }
)

const emit = defineEmits<{ newFramework: []; edit: []; move: [parentId: PrincipleSetId | null]; delete: [] }>()

const menuOpen = ref(false)
const explaining = ref(false)

const framework = computed(() => props.set.parentId !== null)

const held = computed(() => {
  if (props.frameworks.length === 0) return null
  const noun = props.frameworks.length === 1 ? 'framework' : 'frameworks'
  const names = formatProjectList(props.frameworks.map((entry) => entry.name))
  return `‘${props.set.name}’ still holds ${props.frameworks.length} ${noun}: ${names}. Move or delete them first.`
})

const editLabel = computed(() => (props.set.general ? 'Edit description' : 'Rename and describe'))
const moveLabel = computed(() => (framework.value ? 'Move under another language' : 'Move under a language'))
const canMove = computed(() => framework.value || props.destinations.length > 0)

const entries = computed((): PopoverMenuEntry[] => [
  { kind: 'heading', label: `Move ${props.set.name} under` },
  ...props.destinations.map((language): PopoverMenuEntry => ({ kind: 'item', id: language.id, label: language.name })),
  ...(framework.value ? [{ kind: 'item', id: OWN_LANGUAGE, label: 'Make it a language of its own' } as const] : []),
  { kind: 'note', label: 'Projects that use it keep using it.' }
])

const summary = computed(() => {
  const count = props.set.principles.length
  const principles = `${count} ${count === 1 ? 'principle' : 'principles'}`
  return props.set.description ? `${props.set.description} · ${principles}` : principles
})

function pick(id: string): void {
  emit('move', id === OWN_LANGUAGE ? null : asPrincipleSetId(id))
}
</script>

<template>
  <div class="node" :class="[set.general && 'general', framework && 'framework', last && 'last']" :data-testid="`manage-set-${set.id}`">
    <span class="min-w-0 flex-1">
      <strong class="block text-text" :class="framework ? 'font-medium' : 'font-semibold'">{{ set.name }}</strong>
      <span class="block text-caption text-text-subtle">{{ summary }}</span>
    </span>
    <span class="flex gap-0.5">
      <AppButton v-if="!framework && !set.general" size="icon" variant="ghost" :aria-label="`New framework in ${set.name}`" :title="`New framework in ${set.name}`" data-testid="set-new-framework" @click="emit('newFramework')">
        <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </AppButton>
      <AppButton size="icon" variant="ghost" :aria-label="editLabel" :title="editLabel" data-testid="set-edit" @click="emit('edit')">
        <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3" /></svg>
      </AppButton>

      <template v-if="!set.general">
        <button v-if="held" type="button" class="refused focus-ring" aria-disabled="true" :aria-label="held" :title="held" data-testid="set-move-refused" @click="explaining = !explaining">
          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </button>
        <PopoverMenu v-else-if="canMove" v-model:open="menuOpen" :entries="entries" :label="moveLabel" align="right" @pick="pick">
          <template #trigger="{ toggle }">
            <AppButton size="icon" variant="ghost" data-popover-trigger aria-haspopup="menu" :aria-expanded="menuOpen" :aria-label="moveLabel" :title="moveLabel" data-testid="set-move" @click="toggle">
              <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </AppButton>
          </template>
        </PopoverMenu>
        <span v-else class="size-8" aria-hidden="true" />

        <button v-if="held" type="button" class="refused focus-ring" aria-disabled="true" :aria-label="held" :title="held" data-testid="set-delete-refused" @click="explaining = !explaining">
          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>
        </button>
        <AppButton v-else size="icon" variant="danger-quiet" aria-label="Delete" title="Delete" data-testid="set-delete" @click="emit('delete')">
          <svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" /></svg>
        </AppButton>
      </template>
      <span v-else class="w-[66px]" aria-hidden="true" />
    </span>
  </div>
  <p v-if="held && explaining" class="border-t border-dashed border-border-strong bg-canvas px-3.5 pb-2.5 pt-2 text-caption text-text-muted" role="note" data-testid="set-held-reason">
    {{ held }}
  </p>
</template>

<style scoped>
.node {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 52px;
  padding: 8px 14px;
  border-top: 1px solid var(--color-border);
}

.node:hover {
  background: var(--color-surface-raised);
}

.general {
  border-top: 0;
  border-bottom: 4px double var(--color-border-field);
  background: var(--color-surface-raised);
}

.general:hover {
  background: var(--color-surface-hover);
}

.framework {
  padding-left: 48px;
}

.framework::before {
  content: '';
  position: absolute;
  left: 24px;
  top: 0;
  bottom: 50%;
  width: 14px;
  border-bottom: 1px solid var(--color-border-field);
  border-left: 1px solid var(--color-border-field);
  border-bottom-left-radius: var(--radius-control);
}

.framework:not(.last)::after {
  content: '';
  position: absolute;
  left: 24px;
  top: 50%;
  bottom: -1px;
  width: 1px;
  background: var(--color-border-field);
}

.refused {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-control);
  color: var(--color-border-field);
  cursor: not-allowed;
}
</style>
