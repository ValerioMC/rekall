import { ref } from 'vue'

export function useFileDrop(accepts: () => boolean, onFiles: (files: readonly File[]) => void) {
  const over = ref(false)

  function carriesFiles(event: DragEvent): boolean {
    return accepts() && event.dataTransfer?.types.includes('Files') === true
  }

  function onDragover(event: DragEvent): void {
    if (!carriesFiles(event) || !event.dataTransfer) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    over.value = true
  }

  function onDragleave(event: DragEvent): void {
    const inside = event.currentTarget instanceof Node && event.relatedTarget instanceof Node
    if (inside && (event.currentTarget as Node).contains(event.relatedTarget as Node)) return
    over.value = false
  }

  function onDrop(event: DragEvent): void {
    over.value = false
    if (!carriesFiles(event) || !event.dataTransfer) return
    event.preventDefault()
    onFiles([...event.dataTransfer.files])
  }

  return { over, onDragover, onDragleave, onDrop }
}
