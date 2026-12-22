import { createApp } from 'vue'
import DiagramFrame from '@/features/diagram/components/static/DiagramFrame.vue'
import StaticDiagram from '@/features/diagram/components/static/StaticDiagram.vue'
import { drawingOf } from '@/features/diagram/lib/drawing-cache'

/** Draws a Mermaid source into `host` as the console draws a sheet, and takes it down when `signal` aborts. `enlargeable` adds the way to open it over the window. */
export async function showStaticDiagram(host: HTMLElement, source: string, signal: AbortSignal, enlargeable = false): Promise<void> {
  const drawing = await drawingOf(source)
  if (signal.aborted) return
  const app = createApp(enlargeable ? DiagramFrame : StaticDiagram, { drawing })
  app.mount(host)
  signal.addEventListener('abort', () => app.unmount(), { once: true })
}
