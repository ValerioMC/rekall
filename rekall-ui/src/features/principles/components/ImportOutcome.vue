<script setup lang="ts">
import { computed } from 'vue'
import { formatCount } from '@/features/principles/lib/principle-copy'
import {
  countStates,
  differencesIn,
  entriesOf,
  type ImportPlace
} from '@/features/principles/lib/principle-import'
import {
  closingWords,
  createdPhrase,
  keptWords,
  plural,
  rewrittenWords
} from '@/features/principles/lib/principle-import-copy'
import type { PrincipleImportPreview, PrincipleImportResult } from '@/features/principles/model/principles'
import type { PrincipleId } from '@/model/branded'

const props = defineProps<{
  projectTitle: string
  places: readonly ImportPlace[]
  preview: PrincipleImportPreview
  result: PrincipleImportResult
  overwriteIds: readonly PrincipleId[]
}>()

const following = computed(() => props.result.principles.groups.reduce((sum, group) => sum + group.principles.length, 0))
const created = computed(() => createdPhrase(props.preview))
const taken = computed(() => differencesIn(props.places).filter((difference) => props.overwriteIds.includes(difference.id)))
const asPreviewed = computed(() => props.result.rewritten === taken.value.length)
const same = computed(() => countStates(entriesOf(props.places)).same)
const closing = computed(() => closingWords(props.result.principles.leftOutIds.length, props.places))
</script>

<template>
  <div class="outcome" role="status" data-testid="import-outcome">
    <h3 class="text-heading font-semibold text-text">{{ projectTitle }} now follows {{ plural(following, 'principle') }}</h3>
    <dl>
      <div data-testid="import-added">
        <dt>{{ formatCount(result.added) }}</dt>
        <dd>
          <b>added</b><span v-if="created">with {{ created }}</span>
        </dd>
      </div>
      <div data-testid="import-rewritten">
        <dt>{{ formatCount(result.rewritten) }}</dt>
        <dd>
          <b>rewritten</b><span v-if="asPreviewed">{{ rewrittenWords(taken) }}</span>
        </dd>
      </div>
      <div data-testid="import-kept">
        <dt>{{ formatCount(result.kept) }}</dt>
        <dd>
          <b>kept</b><span>{{ keptWords(same, Math.max(0, result.kept - same)) }}</span>
        </dd>
      </div>
    </dl>
    <p class="text-caption text-text-subtle" data-testid="import-closing">{{ closing }}</p>
  </div>
</template>

<style scoped>
.outcome {
  margin-top: 24px;
  animation: drawer var(--motion-move) var(--ease-enter);
}

dl {
  margin: 12px 0 14px;
}

dl div {
  display: flex;
  align-items: baseline;
  gap: 14px;
  padding-block: 8px;
  border-top: 1px solid var(--color-border);
}

dl div:last-child {
  border-bottom: 1px solid var(--color-border);
}

dt {
  min-width: 28px;
  color: var(--color-text);
  font-size: var(--text-title);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

dd {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  gap: 0 10px;
}

dd b {
  min-width: 68px;
  color: var(--color-text);
  font-weight: 600;
}

dd span {
  color: var(--color-text-subtle);
  font-size: var(--text-small);
}

@container transfer (width < 37.5rem) {
  dd {
    display: grid;
  }
}
</style>
