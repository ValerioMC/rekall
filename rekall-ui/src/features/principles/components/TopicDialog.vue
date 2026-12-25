<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppField from '@/components/ui/AppField.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { useConflictField } from '@/features/principles/composables/useConflictField'
import {
  PRINCIPLE_TOPIC_HINT_MAX,
  PRINCIPLE_TOPIC_NAME_MAX,
  type PrincipleTopic
} from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'

const props = withDefaults(defineProps<{ existing?: PrincipleTopic | null }>(), { existing: null })

const emit = defineEmits<{ cancel: []; saved: [] }>()

const store = usePrincipleLibraryStore()
const { conflict, saving, attempt } = useConflictField()
const name = ref(props.existing?.name ?? '')
const hint = ref(props.existing?.hint ?? '')
const heading = computed(() => (props.existing ? `Rename ${props.existing.name}` : 'New topic'))
const canSubmit = computed(() => name.value.trim().length > 0 && !saving.value)

async function submit(): Promise<void> {
  if (!canSubmit.value) return
  const input = { name: name.value.trim(), hint: hint.value.trim() }
  const existing = props.existing
  const saved = existing
    ? await attempt(() => store.updateTopic(existing.id, input), 'Topic saved.')
    : await attempt(() => store.createTopic(input), 'Topic created.')
  if (saved) emit('saved')
}
</script>

<template>
  <AppDialog :label="heading" panel-class="max-w-[520px]" return-focus @dismiss="emit('cancel')">
    <form @submit.prevent="submit">
      <div class="space-y-4 p-5">
        <h2 class="text-title font-semibold text-text">{{ heading }}</h2>
        <AppField label="Name" required :error="conflict">
          <template #default="{ fieldId, describedBy }">
            <AppInput
              :id="fieldId"
              v-model="name"
              :described-by="describedBy"
              :aria-invalid="conflict ? 'true' : undefined"
              :maxlength="PRINCIPLE_TOPIC_NAME_MAX"
              autofocus
              data-testid="topic-dialog-name"
              @update:model-value="conflict = null"
            />
          </template>
        </AppField>
        <AppField label="Hint" hint="Says what belongs under it, wherever a topic is chosen.">
          <template #default="{ fieldId, describedBy }">
            <AppInput
              :id="fieldId"
              v-model="hint"
              :described-by="describedBy"
              :maxlength="PRINCIPLE_TOPIC_HINT_MAX"
              data-testid="topic-dialog-hint"
            />
          </template>
        </AppField>
      </div>
      <div class="flex justify-end gap-2 border-t border-border bg-canvas px-5 py-3">
        <AppButton size="sm" variant="ghost" @click="emit('cancel')">Cancel</AppButton>
        <AppButton size="sm" variant="primary" type="submit" :disabled="!canSubmit" :loading="saving" data-testid="topic-dialog-submit">
          {{ existing ? 'Save' : 'Create topic' }}
        </AppButton>
      </div>
    </form>
  </AppDialog>
</template>
