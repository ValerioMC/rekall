import { defineAsyncComponent } from 'vue'
import MarkdownEditorPlaceholder from '@/components/ui/MarkdownEditorPlaceholder.vue'

/** The markdown editor in a chunk of its own, so CodeMirror and md-editor-v3 download the first time a pane renders. */
export const AsyncMarkdownEditor = defineAsyncComponent({
  loader: () => import('@/components/ui/AppMarkdownEditor.vue'),
  loadingComponent: MarkdownEditorPlaceholder,
  delay: 0
})
