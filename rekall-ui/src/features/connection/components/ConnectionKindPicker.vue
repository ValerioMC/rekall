<script setup lang="ts">
import ConnectionKindIcon from '@/features/connection/components/ConnectionKindIcon.vue'
import { KIND_ORDER } from '@/features/connection/lib/connection-order'
import { CONNECTION_KIND_LABEL, type ConnectionKind } from '@/features/connection/model/connection'

/** The kinds as one choice, in the order every list uses. Fixed once the connection exists. */
defineProps<{ modelValue: ConnectionKind }>()
const emit = defineEmits<{ 'update:modelValue': [kind: ConnectionKind] }>()
</script>

<template>
  <fieldset>
    <legend class="sr-only">System</legend>
    <div class="grid grid-cols-6 gap-1.5">
      <label
        v-for="kind in KIND_ORDER"
        :key="kind"
        :data-testid="`kind-option-${kind}`"
        class="flex h-16 min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-control border text-caption transition-colors duration-(--motion-quick) has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent"
        :class="
          modelValue === kind
            ? 'border-accent bg-accent-soft text-text'
            : 'border-border bg-canvas text-text-muted hover:border-border-strong hover:text-text'
        "
      >
        <input
          type="radio"
          name="connection-kind"
          class="sr-only"
          :value="kind"
          :checked="modelValue === kind"
          :data-testid="`kind-${kind}`"
          @change="emit('update:modelValue', kind)"
        />
        <ConnectionKindIcon :kind="kind" :size="20" :muted="modelValue !== kind" decorative />
        {{ CONNECTION_KIND_LABEL[kind] }}
      </label>
    </div>
  </fieldset>
</template>
