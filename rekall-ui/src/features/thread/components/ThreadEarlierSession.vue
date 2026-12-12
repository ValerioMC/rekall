<script setup lang="ts">
/** The line at the end of an ended session whose words are gone: only Rekall's own records stayed. */
import ThreadGlyph from './ThreadGlyph.vue'
</script>

<template>
  <li class="grid max-w-[720px] grid-cols-[28px_minmax(0,1fr)] gap-x-2.5 py-2" data-testid="thread-earlier-session">
    <span class="relative z-1 grid h-[22px] w-7 place-items-center bg-canvas text-text-muted"><ThreadGlyph name="chat" /></span>
    <div class="min-w-0">
      <p class="min-h-[22px] text-body leading-[22px] font-medium">Conversation not kept</p>
      <p class="max-w-[62ch] text-small text-text-muted">
        This session ended before the console opened. Its messages, questions and approvals are gone; the lines above are Rekall’s own records.
      </p>
    </div>
  </li>
</template>
