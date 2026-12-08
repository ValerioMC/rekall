<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppField from '@/components/ui/AppField.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import FormPanel from '@/components/ui/FormPanel.vue'
import {
  DEVELOPER_ROLE_MAX_CHARACTERS,
  DEVELOPER_SECTION_MAX_CHARACTERS,
  isDeveloperProfileConfigured,
  type DeveloperProfile
} from '@/features/settings/model/developer-profile'
import { useDeveloperProfileStore } from '@/features/settings/store/developerProfile.store'
import { useToastStore } from '@/stores/toast.store'

const toast = useToastStore()
const store = useDeveloperProfileStore()
const { profile } = storeToRefs(store)

const loading = ref(true)
const saving = ref(false)
const role = ref('')
const familiarWith = ref('')
const learning = ref('')
const preferences = ref('')

const draft = computed<DeveloperProfile>(() => ({
  role: role.value,
  familiarWith: familiarWith.value,
  learning: learning.value,
  preferences: preferences.value
}))
const configured = computed<boolean>(() => isDeveloperProfileConfigured(profile.value))
const dirty = computed<boolean>(() => profile.value !== null && !sameProfile(draft.value, profile.value))

function sameProfile(left: DeveloperProfile, right: DeveloperProfile): boolean {
  return (
    left.role.trim() === right.role.trim() &&
    left.familiarWith.trim() === right.familiarWith.trim() &&
    left.learning.trim() === right.learning.trim() &&
    left.preferences.trim() === right.preferences.trim()
  )
}

function fillForm(current: DeveloperProfile): void {
  role.value = current.role
  familiarWith.value = current.familiarWith
  learning.value = current.learning
  preferences.value = current.preferences
}

async function load(): Promise<void> {
  loading.value = true
  try {
    await store.load()
    if (profile.value) fillForm(profile.value)
  } catch (caught) {
    toast.notifyError(caught)
  } finally {
    loading.value = false
  }
}

async function save(): Promise<void> {
  if (!dirty.value) return
  saving.value = true
  try {
    await store.save(draft.value)
    if (profile.value) fillForm(profile.value)
    toast.notify(configured.value ? 'Profile saved. Sessions read it from their next context.' : 'Profile cleared.')
  } catch (caught) {
    toast.notifyError(caught)
  } finally {
    saving.value = false
  }
}

onMounted(() => void load())
</script>

<template>
  <section data-testid="developer-profile-section">
    <Transition name="route-pane" @leave="(_element, done) => done()">
      <div v-if="loading" key="loading" class="skeleton h-80 rounded-card" aria-hidden="true" />

      <FormPanel v-else-if="profile" key="form" title="About you">
        <template #status>
          <AppBadge v-if="configured" tone="safe" dot data-testid="developer-profile-status">Read by sessions</AppBadge>
          <AppBadge v-else dot data-testid="developer-profile-status">Not set</AppBadge>
        </template>

        <form class="px-5 pt-4 pb-5" @submit.prevent="save">
          <div class="mb-5 max-w-[70ch] space-y-2 text-small leading-relaxed text-text-subtle">
            <p>
              Sessions read this before they explain anything to you: a step's guide, a note, a wrapup, a diagram.
              They build on what you know well and explain closely what you want unpacked. It never shapes the brief
              a working session builds from.
            </p>
            <p v-if="!configured" data-testid="developer-profile-fallback">
              Until you fill it in, sessions write for an experienced engineer reviewing without the code open.
            </p>
          </div>

          <AppField label="Role and background" hint="Sets how deep an explanation goes and the words it can assume.">
            <template #default="{ fieldId, describedBy }">
              <AppInput
                :id="fieldId"
                v-model="role"
                :described-by="describedBy"
                :maxlength="DEVELOPER_ROLE_MAX_CHARACTERS"
                placeholder="Backend architect, 15 years of Java and SQL"
                data-testid="developer-profile-role"
              />
            </template>
          </AppField>

          <div class="grid grid-cols-2 gap-x-4 @max-[940px]:grid-cols-1">
            <AppField label="Familiar with" hint="Used as shared vocabulary and for analogies, never taught from scratch.">
              <template #default="{ fieldId, describedBy }">
                <AppTextarea
                  :id="fieldId"
                  v-model="familiarWith"
                  :described-by="describedBy"
                  :rows="4"
                  prose
                  :maxlength="DEVELOPER_SECTION_MAX_CHARACTERS"
                  placeholder="Java, Spring, SQL, hexagonal architecture"
                  data-testid="developer-profile-familiar-with"
                />
              </template>
            </AppField>

            <AppField label="Explain more closely" hint="Mechanics, lifecycles and idioms in these areas are unpacked.">
              <template #default="{ fieldId, describedBy }">
                <AppTextarea
                  :id="fieldId"
                  v-model="learning"
                  :described-by="describedBy"
                  :rows="4"
                  prose
                  :maxlength="DEVELOPER_SECTION_MAX_CHARACTERS"
                  placeholder="Vue 3 reactivity, CSS grid, Rust lifetimes"
                  data-testid="developer-profile-learning"
                />
              </template>
            </AppField>
          </div>

          <AppField label="How to explain to you" hint="The order, structure and review focus a session gives its explanations.">
            <template #default="{ fieldId, describedBy }">
              <AppTextarea
                :id="fieldId"
                v-model="preferences"
                :described-by="describedBy"
                :rows="3"
                prose
                :maxlength="DEVELOPER_SECTION_MAX_CHARACTERS"
                placeholder="Lead with behaviour and trade-offs, draw a diagram where layers meet, end with what to check in review"
                data-testid="developer-profile-preferences"
              />
            </template>
          </AppField>

          <div class="flex items-center justify-between gap-4 border-t border-border pt-4">
            <p class="text-caption text-text-subtle">Empty a field and save to clear it.</p>
            <AppButton
              size="sm"
              type="submit"
              :variant="dirty ? 'primary' : 'secondary'"
              :disabled="!dirty"
              :loading="saving"
              data-testid="developer-profile-save"
            >
              Save
            </AppButton>
          </div>
        </form>
      </FormPanel>

      <div v-else key="error" class="flex flex-col items-start gap-3 text-small text-text-subtle">
        <p>Couldn't read the developer profile.</p>
        <AppButton size="sm" variant="secondary" data-testid="developer-profile-retry" @click="load">Retry</AppButton>
      </div>
    </Transition>
  </section>
</template>
