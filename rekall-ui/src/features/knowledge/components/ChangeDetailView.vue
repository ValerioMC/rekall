<script setup lang="ts">
import { AsyncMarkdownEditor as AppMarkdownEditor } from '@/components/ui/AsyncMarkdownEditor'
import EntryAddress from '@/features/knowledge/components/EntryAddress.vue'
import VersionComparison from '@/features/knowledge/components/VersionComparison.vue'
import type { ChangeDetail } from '@/features/knowledge/lib/change-detail'

/** What accepting a change would add, remove or turn into something else. */
defineProps<{ detail: ChangeDetail }>()
</script>

<template>
  <div class="@container flex min-w-0 flex-col gap-2.5" data-testid="change-detail">
    <template v-if="detail.kind === 'comparison'">
      <p v-if="detail.lead" class="text-small text-text-muted">{{ detail.lead }}</p>
      <p v-for="rename in detail.renames" :key="rename" class="text-small text-text-muted" data-testid="change-rename">{{ rename }}</p>
      <VersionComparison
        v-if="detail.before !== detail.after"
        :before="detail.before"
        :after="detail.after"
        :before-title="detail.beforeTitle"
        :after-title="detail.afterTitle"
      />
    </template>

    <section v-else class="overflow-hidden rounded-control border border-border bg-canvas" :aria-label="detail.title">
      <h4 class="border-b border-border px-3 py-1.5 text-caption font-semibold text-text-subtle">{{ detail.title }}</h4>
      <div
        v-if="detail.kind === 'block'"
        class="whitespace-pre-wrap px-3 py-1.5 font-mono text-caption leading-relaxed text-text [overflow-wrap:anywhere]"
        :class="detail.tone === 'added' ? 'bg-safe-soft' : 'bg-danger-soft'"
        :data-testid="`change-block-${detail.tone}`"
      >{{ detail.text }}</div>
      <template v-else>
        <dl class="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3.5 gap-y-1.5 p-3 text-small" data-testid="change-facts">
          <template v-for="fact in detail.facts" :key="fact.label">
            <dt class="text-text-subtle">{{ fact.label }}</dt>
            <dd class="min-w-0 text-text [overflow-wrap:anywhere]">
              <EntryAddress v-if="fact.code" :address="fact.value" />
              <template v-else>{{ fact.value }}</template>
            </dd>
          </template>
        </dl>
        <div v-if="detail.markdown" class="border-t border-border px-3 py-2">
          <AppMarkdownEditor :model-value="detail.markdown" readonly bare :read-settings="false" />
        </div>
      </template>
    </section>

    <p v-if="detail.kind === 'block' && detail.alsoRemoved.length" class="text-small text-text-muted" data-testid="change-also-removes">
      Also removes {{ detail.alsoRemoved.length }} Where to find it {{ detail.alsoRemoved.length === 1 ? 'entry' : 'entries' }}:
      <span v-for="entry in detail.alsoRemoved" :key="entry.id" class="mr-2">
        <b class="text-text">{{ entry.name }}</b> <EntryAddress :address="entry.address" />
      </span>
    </p>
  </div>
</template>
