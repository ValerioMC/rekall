import type { DiagramPalette } from './diagram-palette'
import { drawSource, type SheetDrawing } from './sheet-drawing'

/** Drawing is slow and a page that redraws itself asks again for the same source, so each source is drawn once per palette. */
const drawn = new Map<string, Promise<SheetDrawing>>()

export function drawingOf(source: string, palette: DiagramPalette = 'console'): Promise<SheetDrawing> {
  const key = `${palette}\n${source}`
  const cached = drawn.get(key)
  if (cached) return cached
  const drawing = drawSource(source, palette)
  drawing.catch(() => drawn.delete(key))
  drawn.set(key, drawing)
  return drawing
}
