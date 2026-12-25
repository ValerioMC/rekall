<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppField from '@/components/ui/AppField.vue'
import AppInput from '@/components/ui/AppInput.vue'
import {
  PRINCIPLE_SET_DESCRIPTION_MAX,
  PRINCIPLE_SET_NAME_MAX,
  type PrincipleSet,
  type PrincipleSetInput
} from '@/features/principles/model/principles'

const props = withDefaults(
  defineProps<{
    existing?: PrincipleSet | null
    /** The language a new framework goes under; null creates a language. */
    parent?: PrincipleSet | null
    sending?: boolean
  }>(),
  { existing: null, parent: null, sending: false }
)

const emit = defineEmits<{
  cancel: []
  submit: [input: PrincipleSetInput]
}>()

const name = ref(props.existing?.name ?? '')
const description = ref(props.existing?.description ?? '')
const isEditing = computed(() => props.existing !== null)
const canSubmit = computed(() => name.value.trim().length > 0 && !props.sending)
const kind = computed(() => (props.parent ? 'framework' : 'language'))
const heading = computed(() => {
  if (isEditing.value) return `Edit ${props.existing?.parentId ? 'framework' : 'language'}`
  return props.parent ? `New framework in ${props.parent.name}` : 'New language'
})

function submit(): void {
  if (!canSubmit.value) return
  emit('submit', {
    name: name.value.trim(),
    description: description.value.trim(),
    ...(props.parent ? { parentId: props.parent.id } : {})
  })
}
</script>

<template>
  <AppDialog
    :label="heading"
    panel-class="max-w-[440px]"
    return-focus
    @dismiss="emit('cancel')"
  >
    <form @submit.prevent="submit">
      <div class="space-y-4 p-5">
        <h2 class="text-title font-semibold text-text">{{ heading }}</h2>

        <AppField label="Name" required>
          <template #default="{ fieldId }">
            <AppInput
              :id="fieldId"
              v-model="name"
              :placeholder="parent ? 'Tauri' : 'Rust'"
              :maxlength="PRINCIPLE_SET_NAME_MAX"
              autofocus
              data-testid="set-dialog-name"
            />
          </template>
        </AppField>

        <AppField label="Short description">
          <template #default="{ fieldId }">
            <AppInput
              :id="fieldId"
              v-model="description"
              :placeholder="parent ? 'A desktop window over a Rust core' : 'Any project written in Rust'"
              :maxlength="PRINCIPLE_SET_DESCRIPTION_MAX"
              data-testid="set-dialog-description"
            />
          </template>
        </AppField>
      </div>

      <div class="flex justify-end gap-2 border-t border-border bg-canvas px-5 py-3">
        <AppButton size="sm" variant="ghost" @click="emit('cancel')">Cancel</AppButton>
        <AppButton
          size="sm"
          variant="primary"
          type="submit"
          :disabled="!canSubmit"
          :loading="sending"
          data-testid="set-dialog-submit"
        >
          {{ isEditing ? 'Save' : `Create ${kind}` }}
        </AppButton>
      </div>
    </form>
  </AppDialog>
</template>
