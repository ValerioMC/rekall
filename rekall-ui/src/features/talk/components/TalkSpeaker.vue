<script setup lang="ts">
export type SpeakerState = 'off' | 'on' | 'speaking'

defineProps<{ state: SpeakerState }>()
</script>

<template>
  <svg
    class="shrink-0"
    :class="{ 'is-speaking': state === 'speaking' }"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    stroke-width="1.4"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M2.4 6.3h2.1L7.9 3.5v9L4.5 9.7H2.4Z" />
    <path v-if="state === 'off'" d="m10.6 6.4 3.2 3.2M13.8 6.4l-3.2 3.2" />
    <template v-else>
      <path class="wave" d="M10.3 6.1a2.8 2.8 0 0 1 0 3.8" />
      <path class="wave" d="M12.2 4.3a5.3 5.3 0 0 1 0 7.4" />
    </template>
  </svg>
</template>

<style scoped>
.is-speaking .wave {
  opacity: 0.35;
  animation: speaks 620ms ease-in-out infinite alternate;
}

.is-speaking .wave + .wave {
  animation-delay: 210ms;
}

@keyframes speaks {
  from {
    opacity: 0.25;
  }

  to {
    opacity: 1;
  }
}

:root[data-motion='reduced'] .is-speaking .wave {
  opacity: 1;
  animation: none;
}
</style>
