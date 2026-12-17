<script setup lang="ts">
import AppNavMenu from '@/components/console/AppNavMenu.vue'
import HeaderProjectSwitch from '@/components/shell/HeaderProjectSwitch.vue'
import HistoryArrows from '@/components/shell/HistoryArrows.vue'
</script>

<template>
  <div class="flex min-w-0 flex-1 items-center gap-2 self-stretch" data-testid="header-navigation">
    <HistoryArrows />
    <AppNavMenu />
    <div class="header-project-switch flex min-w-0 items-center">
      <HeaderProjectSwitch />
    </div>
  </div>
</template>
