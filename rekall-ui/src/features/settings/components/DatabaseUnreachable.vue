<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppCard from '@/components/ui/AppCard.vue'
import DatabaseFolderField from '@/features/settings/components/DatabaseFolderField.vue'
import RestartingOverlay from '@/features/settings/components/RestartingOverlay.vue'
import { useDatabaseSetup } from '@/features/settings/composables/useDatabaseSetup'
import type { DatabaseEntry, DatabaseStatus } from '@/features/settings/model/settings'

const props = defineProps<{ status: DatabaseStatus }>()

const { phase, error, switchTo } = useDatabaseSetup()
const addingNew = ref(false)
const switchingId = ref<string | null>(null)
const heading = ref<HTMLHeadingElement | null>(null)

const otherReachable = computed(() =>
  props.status.databases.filter((entry) => !entry.active && entry.reachable)
)

async function onSwitch(entry: DatabaseEntry): Promise<void> {
  switchingId.value = entry.id
  await switchTo(entry)
  switchingId.value = null
}

onMounted(async () => {
  await nextTick()
  heading.value?.focus()
})
</script>

<template>
  <div class="fade-in flex h-full items-center justify-center p-6" data-testid="database-unreachable">
    <div class="w-full max-w-[560px]">
      <div class="mb-6 flex items-center gap-3">
        <div
          class="grid size-10 shrink-0 place-items-center rounded-control border border-danger bg-danger-soft text-heading font-bold text-danger"
          aria-hidden="true"
        >
          !
        </div>
        <div>
          <h1
            ref="heading"
            tabindex="-1"
            class="text-heading font-semibold tracking-[-0.015em] text-text outline-none"
          >
            Can't reach this database
          </h1>
          <p class="font-mono text-micro text-text-subtle">context, anchored</p>
        </div>
      </div>

      <AppCard>
        <Transition name="route-pane" @leave="(_element, done) => done()">
          <RestartingOverlay v-if="phase === 'restarting'" key="restarting" />
          <div v-else key="recovery">
            <p class="mb-1.5 text-body leading-relaxed text-text-muted">
              <strong class="text-text">{{ props.status.active?.label }}</strong> was last configured at
            </p>
            <p
              class="mb-5 truncate rounded-control border border-border bg-canvas px-3 py-2 font-mono text-small text-text-subtle"
              :title="props.status.active?.path"
            >
              {{ props.status.active?.path }}
            </p>
            <p class="mb-5 text-small leading-relaxed text-text-subtle">
              That folder isn't there right now. Nothing has been lost — reconnect it and reopen
              Rekall, pick another database below, or add a new one.
            </p>

            <Transition name="fade-quick" @leave="(_element, done) => done()">
              <p v-if="error" class="mb-4 text-small text-danger" role="alert">{{ error }}</p>
            </Transition>

            <template v-if="otherReachable.length && !addingNew">
              <p class="mb-2 eyebrow text-caption">
                Other databases
              </p>
              <ul class="mb-5 space-y-2">
                <li
                  v-for="entry in otherReachable"
                  :key="entry.id"
                  class="flex items-center justify-between gap-3 rounded-control border border-border bg-canvas px-3.5 py-2.5"
                >
                  <span class="min-w-0">
                    <span class="block truncate text-body text-text">{{ entry.label }}</span>
                    <span class="block truncate font-mono text-caption text-text-subtle" :title="entry.path">
                      {{ entry.path }}
                    </span>
                  </span>
                  <AppButton
                    size="sm"
                    variant="secondary"
                    :loading="switchingId === entry.id"
                    :disabled="phase === 'submitting'"
                    @click="onSwitch(entry)"
                  >
                    Switch
                  </AppButton>
                </li>
              </ul>
            </template>

            <Transition name="disclosure" @leave="(_element, done) => done()">
              <AppButton v-if="!addingNew" key="add-trigger" variant="ghost" size="sm" @click="addingNew = true">
                + Add a different database
              </AppButton>
              <DatabaseFolderField v-else key="add-form" autofocus cancellable submit-label="Add database" @cancel="addingNew = false" />
            </Transition>
          </div>
        </Transition>
      </AppCard>
    </div>
  </div>
</template>
