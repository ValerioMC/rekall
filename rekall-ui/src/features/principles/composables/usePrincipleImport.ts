import { computed, ref } from 'vue'
import { ApiError } from '@/api/client'
import { previewPrincipleImport } from '@/features/principles/api/principles.api'
import { createsPlaces, IMPORT_FILE_MAX_BYTES } from '@/features/principles/lib/principle-import'
import type { PrincipleImportPreview, PrincipleImportResult } from '@/features/principles/model/principles'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { useProjectPrinciplesStore } from '@/features/principles/store/projectPrinciples.store'
import type { PrincipleId, ProjectId } from '@/model/branded'

export interface ImportFailure {
  readonly message: string
  readonly answered: boolean
}

export type ImportPhase =
  | { readonly kind: 'choosing' }
  | { readonly kind: 'refused'; readonly fileName: string | null; readonly message: string }
  | { readonly kind: 'reading'; readonly fileName: string }
  | {
      readonly kind: 'previewing'
      readonly fileName: string
      readonly preview: PrincipleImportPreview
      readonly failure: ImportFailure | null
    }
  | { readonly kind: 'importing'; readonly fileName: string; readonly preview: PrincipleImportPreview }
  | {
      readonly kind: 'done'
      readonly fileName: string
      readonly preview: PrincipleImportPreview
      readonly result: PrincipleImportResult
    }

export function usePrincipleImport(projectId: ProjectId) {
  const projectStore = useProjectPrinciplesStore()
  const libraryStore = usePrincipleLibraryStore()

  const phase = ref<ImportPhase>({ kind: 'choosing' })
  const overwriteIds = ref<readonly PrincipleId[]>([])
  const importing = computed(() => phase.value.kind === 'importing')
  let chosenText = ''
  let reading = 0

  async function read(files: readonly File[]): Promise<void> {
    const [file, ...others] = files
    if (!file || importing.value) return
    if (others.length > 0) {
      phase.value = { kind: 'refused', fileName: null, message: 'One file at a time.' }
      return
    }
    if (file.size > IMPORT_FILE_MAX_BYTES) {
      phase.value = { kind: 'refused', fileName: file.name, message: 'This file is too large to be a principles file.' }
      return
    }
    reading += 1
    const attempt = reading
    overwriteIds.value = []
    phase.value = { kind: 'reading', fileName: file.name }
    const text = await file.text().catch(() => null)
    const next = text === null ? unreadable(file.name) : await previewOf(file.name, text)
    if (attempt !== reading) return
    chosenText = text ?? ''
    phase.value = next
  }

  async function previewOf(fileName: string, text: string): Promise<ImportPhase> {
    try {
      const preview = await previewPrincipleImport(projectId, text)
      return { kind: 'previewing', fileName, preview, failure: null }
    } catch (failure: unknown) {
      return { kind: 'refused', fileName, message: messageOf(failure) }
    }
  }

  function chooseAnother(): void {
    if (importing.value) return
    reading += 1
    overwriteIds.value = []
    phase.value = { kind: 'choosing' }
  }

  function takeFromFile(id: PrincipleId, taken: boolean): void {
    const others = overwriteIds.value.filter((other) => other !== id)
    overwriteIds.value = taken ? [...others, id] : others
  }

  async function start(): Promise<void> {
    if (phase.value.kind !== 'previewing') return
    const { fileName, preview } = phase.value
    phase.value = { kind: 'importing', fileName, preview }
    try {
      const result = await projectStore.importFile(projectId, { file: chosenText, overwriteIds: overwriteIds.value })
      phase.value = { kind: 'done', fileName, preview, result }
    } catch (failure: unknown) {
      const answered = failure instanceof ApiError && failure.status > 0
      phase.value = { kind: 'previewing', fileName, preview, failure: { message: messageOf(failure), answered } }
      return
    }
    if (createsPlaces(preview)) await libraryStore.load().catch(() => undefined)
  }

  return { phase, overwriteIds, importing, read, chooseAnother, takeFromFile, start }
}

function unreadable(fileName: string): ImportPhase {
  return { kind: 'refused', fileName, message: 'This file could not be read.' }
}

function messageOf(failure: unknown): string {
  return failure instanceof Error ? failure.message : String(failure)
}
