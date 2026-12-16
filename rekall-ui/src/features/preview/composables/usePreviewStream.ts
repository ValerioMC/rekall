import { onScopeDispose } from 'vue'
import { subscribeToFrame } from '@/common/stream/consoleEventStream'
import { PreviewSessionStreamEventSchema } from '@/features/preview/api/schemas/preview.schema'
import { usePreviewStore } from '@/features/preview/store/usePreviewStore'

/** Keeps active task live previews synchronized with `preview-session` SSE frames. */
export function usePreviewStream(): void {
  const previewStore = usePreviewStore()
  const unsubscribe = subscribeToFrame('preview-session', (event) => {
    let payload: unknown
    try {
      payload = JSON.parse((event as MessageEvent<string>).data)
    } catch {
      return
    }
    const parsed = PreviewSessionStreamEventSchema.safeParse(payload)
    if (!parsed.success) return
    previewStore.applyStreamEvent(parsed.data)
  })
  onScopeDispose(unsubscribe)
}
