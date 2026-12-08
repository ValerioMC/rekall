import { defineAsyncComponent } from 'vue'

/** The terminal screen in a chunk of its own, so xterm downloads the first time a terminal shows. */
export const AsyncTerminalScreen = defineAsyncComponent(() => import('@/features/claude/components/TerminalScreen.vue'))
