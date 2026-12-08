<script setup lang="ts">
import { computed } from 'vue'
import type { Place } from '@/common/shell/history-place'
import { placeTitleOf } from '@/common/shell/history-trail-view'

/** A trail place's title, with the word that names its kind set apart so the trail can tone it. */
const props = defineProps<{ place: Place }>()

const title = computed(() => placeTitleOf(props.place))
</script>

<template>
  <template v-if="title.owner !== null">
    <span :class="{ 'font-mono text-small': title.ownerIsTaskCode }">{{ title.owner }}</span><span class="place-separator"> · </span>
  </template>
  <span class="place-word" data-testid="history-trail-word">{{ title.word }}</span>
  <template v-if="title.tail !== null"><span class="place-separator"> · </span>{{ title.tail }}</template>
</template>
