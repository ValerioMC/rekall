<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import AppBadge from '@/components/ui/AppBadge.vue'
import { isDeveloperProfileConfigured } from '@/features/settings/model/developer-profile'
import { useDeveloperProfileStore } from '@/features/settings/store/developerProfile.store'

const { profile } = storeToRefs(useDeveloperProfileStore())
const configured = computed<boolean>(() => isDeveloperProfileConfigured(profile.value))
</script>

<template>
  <AppBadge v-if="profile" :tone="configured ? 'safe' : 'neutral'" dot data-testid="developer-profile-status">
    {{ configured ? 'Read by sessions' : 'Not set' }}
  </AppBadge>
</template>
