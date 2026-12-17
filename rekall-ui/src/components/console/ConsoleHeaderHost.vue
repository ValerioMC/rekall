<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AnchorBar from '@/components/console/AnchorBar.vue'
import TagsPanel from '@/features/tags/components/TagsPanel.vue'
import { useHasCustomHeader } from '@/composables/useHeaderAnchor'
import { useRunQueueStore } from '@/features/queue/store/runQueue.store'

/**
 * The header content every working screen shares: the status capsule, the Tools capsule, and the
 * Tags panel its key opens. Mounted once by the shell, so a change of screen never rebuilds it.
 */
const router = useRouter()
const route = useRoute()
const queue = useRunQueueStore()
const hasCustomHeader = useHasCustomHeader()
const showsBar = computed(() => !route.meta.customHeader && !hasCustomHeader.value)
const tagsOpen = ref(false)

watch(
  () => route.path,
  () => {
    tagsOpen.value = false
    queue.closePanel()
  }
)
</script>

<template>
  <AnchorBar v-if="showsBar" @open-settings="router.push('/settings')" @open-tags="tagsOpen = true" />
  <Transition name="dialog">
    <TagsPanel v-if="tagsOpen" @close="tagsOpen = false" />
  </Transition>
</template>
