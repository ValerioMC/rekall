<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppField from '@/components/ui/AppField.vue'
import AppInput from '@/components/ui/AppInput.vue'
import AppTextarea from '@/components/ui/AppTextarea.vue'
import { useConflictField } from '@/features/principles/composables/useConflictField'
import {
  PRINCIPLE_SET_DESCRIPTION_MAX,
  PRINCIPLE_RECOGNITION_MAX,
  PRINCIPLE_SET_NAME_MAX,
  type PrincipleSet,
  type PrincipleSetInput
} from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'

const props = withDefaults(
  defineProps<{
    existing?: PrincipleSet | null
    parent?: PrincipleSet | null
  }>(),
  { existing: null, parent: null }
)

const emit = defineEmits<{ cancel: []; saved: [set: PrincipleSet] }>()

const store = usePrincipleLibraryStore()
const { conflict, refusal, saving, attempt } = useConflictField({ showsRefusal: true })
const form = ref<HTMLFormElement | null>(null)
const name = ref(props.existing?.name ?? '')
const description = ref(props.existing?.description ?? '')
const files = ref(props.existing?.filePatterns.join('\n') ?? '')
const packages = ref(props.existing?.packageNames.join('\n') ?? '')
const general = computed(() => props.existing?.general === true)
const framework = computed(() => Boolean(props.parent ?? props.existing?.parentId))
const kind = computed(() => (framework.value ? 'framework' : 'language'))
const heading = computed(() => {
  if (general.value) return 'Describe General'
  if (props.existing) return `Rename and describe ${props.existing.name}`
  return props.parent ? `New framework in ${props.parent.name}` : 'New language'
})
const example = computed(() => {
  if (general.value) return 'Principles for any application, whatever its language.'
  return framework.value ? 'A desktop window over a Rust core' : 'Any project written in Rust'
})
const everyFile = computed(() => {
  const language = props.parent?.name ?? store.setById(props.existing?.parentId ?? null)?.name
  return language ? `every ${language} file` : 'every file of its language'
})
const filesHint = computed(() =>
  framework.value
    ? `One pattern per line, such as **/routes/**. With no pattern and no package, these principles apply to ${everyFile.value}.`
    : 'One pattern per line, such as *.rs. Left empty, these principles apply to every file.'
)
const packagesHint = computed(
  () => `One name per line, as the code writes it. With no package and no pattern, these principles apply to ${everyFile.value}.`
)
const canSubmit = computed(() => name.value.trim().length > 0 && !saving.value)

function linesOf(written: string): string[] {
  return written.split('\n').map((line) => line.trim()).filter((line) => line !== '')
}

function listToSend(written: string): string[] | undefined {
  const lines = linesOf(written)
  return props.existing || lines.length > 0 ? lines : undefined
}

function recognition(): PrincipleSetInput {
  return { filePatterns: listToSend(files.value), packageNames: framework.value ? listToSend(packages.value) : undefined }
}

async function submit(): Promise<void> {
  if (!canSubmit.value) return
  const words = { description: description.value.trim() }
  const input = general.value ? words : { ...words, ...recognition(), name: name.value.trim() }
  const existing = props.existing
  const noun = general.value ? 'General' : framework.value ? 'Framework' : 'Language'
  const saved = existing
    ? await attempt(() => store.updateSet(existing.id, input), `${noun} saved.`)
    : await attempt(() => store.createSet({ ...input, ...(props.parent ? { parentId: props.parent.id } : {}) }), `${noun} created.`)
  if (saved) emit('saved', saved)
}

onMounted(() => {
  form.value?.querySelector('input')?.focus()
})
</script>

<template>
  <AppDialog :label="heading" panel-class="max-w-[520px]" return-focus @dismiss="emit('cancel')">
    <form ref="form" @submit.prevent="submit">
      <div class="space-y-4 p-5">
        <h2 class="text-title font-semibold text-text">{{ heading }}</h2>

        <AppField v-if="!general" label="Name" required :error="conflict">
          <template #default="{ fieldId, describedBy }">
            <AppInput
              :id="fieldId"
              v-model="name"
              :described-by="describedBy"
              :aria-invalid="conflict ? 'true' : undefined"
              :placeholder="framework ? 'Tauri' : 'Rust'"
              :maxlength="PRINCIPLE_SET_NAME_MAX"
              data-testid="set-dialog-name"
              @update:model-value="conflict = null"
            />
          </template>
        </AppField>

        <AppField label="What it is for" hint="Shown beside the name wherever a project chooses it.">
          <template #default="{ fieldId, describedBy }">
            <AppInput
              :id="fieldId"
              v-model="description"
              :described-by="describedBy"
              :placeholder="example"
              :maxlength="PRINCIPLE_SET_DESCRIPTION_MAX"
              data-testid="set-dialog-description"
            />
          </template>
        </AppField>

        <AppField v-if="!general" label="Files" optional :hint="filesHint" :error="refusal">
          <template #default="{ fieldId, describedBy }">
            <AppTextarea
              :id="fieldId"
              v-model="files"
              :described-by="describedBy"
              :aria-invalid="refusal ? 'true' : undefined"
              :rows="3"
              :maxlength="PRINCIPLE_RECOGNITION_MAX"
              data-testid="set-dialog-files"
              @update:model-value="refusal = null"
            />
          </template>
        </AppField>

        <AppField v-if="framework" label="Packages" optional :hint="packagesHint">
          <template #default="{ fieldId, describedBy }">
            <AppTextarea
              :id="fieldId"
              v-model="packages"
              :described-by="describedBy"
              :rows="3"
              :maxlength="PRINCIPLE_RECOGNITION_MAX"
              data-testid="set-dialog-packages"
            />
          </template>
        </AppField>
      </div>

      <div class="flex justify-end gap-2 border-t border-border bg-canvas px-5 py-3">
        <AppButton size="sm" variant="ghost" @click="emit('cancel')">Cancel</AppButton>
        <AppButton size="sm" variant="primary" type="submit" :disabled="!canSubmit" :loading="saving" data-testid="set-dialog-submit">
          {{ existing ? 'Save' : `Create ${kind}` }}
        </AppButton>
      </div>
    </form>
  </AppDialog>
</template>
