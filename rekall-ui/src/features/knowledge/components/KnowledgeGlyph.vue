<script setup lang="ts">
import type { ChangeSubject } from '@/features/knowledge/model/change'

/** The marks of the knowledge base: its book, its waiting changes, a discussion and the kinds of record a change is about. The caller sizes it. */
defineProps<{ shape: ChangeSubject | 'BOOK' | 'CHANGES' | 'HISTORY' | 'DISCUSS' }>()

const PAGE_PATH = 'M4 2h5.5L13 5.5V14H4ZM9.5 2v3.5H13M6.5 8.5h4M6.5 11h4'

const PATHS: Readonly<Record<ChangeSubject | 'BOOK' | 'CHANGES' | 'HISTORY' | 'DISCUSS', string>> = {
  BOOK: 'M8 4C6.5 2.8 4.5 2.5 2 2.8v9.7c2.5-.3 4.5 0 6 1.2 1.5-1.2 3.5-1.5 6-1.2V2.8c-2.5-.3-4.5 0-6 1.2Zm0 0v9.7',
  CHANGES: 'M5 2.5v7M1.5 6h7M8 12.5h6.5',
  HISTORY: 'M8 4.5V8l2.5 1.5M2.8 6a5.5 5.5 0 1 1 0 4M2.5 3v3.2h3.2',
  DISCUSS: 'M13.5 3H2.5v8h2.75v2.5L9 11h4.5ZM5 6.5h6M5 8.5h4',
  PAGE: PAGE_PATH,
  BLUEPRINT: PAGE_PATH,
  COORDINATE: 'M8 14s4.5-4.2 4.5-8a4.5 4.5 0 0 0-9 0c0 3.8 4.5 8 4.5 8Zm0-6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
  COMPONENT: 'M8 1.8 13.8 5v6L8 14.2 2.2 11V5ZM2.2 5 8 8.2 13.8 5M8 8.2v6'
}
</script>

<template>
  <svg class="shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path :d="PATHS[shape]" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
</template>
