import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ApiError } from '@/api/client'
import * as api from '@/features/principles/api/principles.api'
import { usePrincipleImport } from '@/features/principles/composables/usePrincipleImport'
import { IMPORT_FILE_MAX_BYTES } from '@/features/principles/lib/principle-import'
import type { PrincipleImportPreview, PrincipleImportResult } from '@/features/principles/model/principles'
import { useProjectPrinciplesStore } from '@/features/principles/store/projectPrinciples.store'
import { library, topics, VALUES_ID, VEGA_ID } from './principle-fixtures'
import { importPreview } from './principle-import-fixtures'

vi.mock('@/features/principles/api/principles.api')

const file = new File(['{"format":"rekall-principles"}'], 'rekall-principles.json')
const result: PrincipleImportResult = {
  added: 1,
  rewritten: 1,
  kept: 1,
  principles: { setIds: [], principleIds: [], leftOutIds: [], groups: [], totalCharacters: 7 }
}

async function previewed(preview = importPreview()) {
  vi.mocked(api.previewPrincipleImport).mockResolvedValue(preview)
  const importer = usePrincipleImport(VEGA_ID)
  await importer.read([file])
  return importer
}

describe('usePrincipleImport', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue(library)
    vi.mocked(api.fetchPrincipleTopics).mockResolvedValue(topics)
  })

  it('reads the file, asks for its preview and imports with the texts taken', async () => {
    vi.mocked(api.importPrinciples).mockResolvedValue(result)
    vi.mocked(api.previewPrincipleImport).mockResolvedValue(importPreview())
    const { phase, read, takeFromFile, start } = usePrincipleImport(VEGA_ID)
    expect(phase.value.kind).toBe('choosing')

    const reading = read([file])
    expect(phase.value).toEqual({ kind: 'reading', fileName: 'rekall-principles.json' })
    await reading
    expect(phase.value.kind).toBe('previewing')
    takeFromFile(VALUES_ID, true)
    const writing = start()
    expect(phase.value.kind).toBe('importing')
    await writing

    expect(phase.value).toMatchObject({ kind: 'done', result })
    expect(api.previewPrincipleImport).toHaveBeenCalledWith(VEGA_ID, '{"format":"rekall-principles"}')
    expect(api.importPrinciples).toHaveBeenCalledWith(VEGA_ID, { file: '{"format":"rekall-principles"}', overwriteIds: [VALUES_ID] })
    expect(useProjectPrinciplesStore().principlesOf(VEGA_ID).totalCharacters).toBe(7)
    expect(api.fetchPrincipleSets).not.toHaveBeenCalled()
  })

  it('loads the library again when the import created a topic', async () => {
    vi.mocked(api.importPrinciples).mockResolvedValue(result)
    const { start } = await previewed(importPreview({ newTopics: ['Persistence'] }))

    await start()

    expect(api.fetchPrincipleSets).toHaveBeenCalledTimes(1)
    expect(api.fetchPrincipleTopics).toHaveBeenCalledTimes(1)
  })

  it('shows the refusal of the server and reads another file after it', async () => {
    vi.mocked(api.previewPrincipleImport).mockRejectedValueOnce(new ApiError(400, 'This is not a principles file.', 'x'))
    const { phase, read } = usePrincipleImport(VEGA_ID)

    await read([new File(['{}'], 'package-lock.json')])
    expect(phase.value).toEqual({ kind: 'refused', fileName: 'package-lock.json', message: 'This is not a principles file.' })

    vi.mocked(api.previewPrincipleImport).mockResolvedValue(importPreview())
    await read([file])
    expect(phase.value.kind).toBe('previewing')
  })

  it('refuses several files and a file too large without asking the server', async () => {
    const { phase, read } = usePrincipleImport(VEGA_ID)

    await read([file, file])
    expect(phase.value).toMatchObject({ kind: 'refused', fileName: null })

    const huge = new File(['x'], 'film.mov')
    Object.defineProperty(huge, 'size', { value: IMPORT_FILE_MAX_BYTES + 1 })
    await read([huge])
    expect(phase.value).toMatchObject({ kind: 'refused', fileName: 'film.mov' })
    expect(api.previewPrincipleImport).not.toHaveBeenCalled()
  })

  it('drops the answer for a file that was given up', async () => {
    let answer: (preview: PrincipleImportPreview) => void = () => undefined
    vi.mocked(api.previewPrincipleImport).mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { phase, read, chooseAnother } = usePrincipleImport(VEGA_ID)

    const reading = read([file])
    await flushPromises()
    chooseAnother()
    answer(importPreview())
    await reading

    expect(phase.value.kind).toBe('choosing')
  })

  it('keeps the choices after a failure and sends them again', async () => {
    vi.mocked(api.importPrinciples).mockRejectedValueOnce(new ApiError(500, 'Disk full.', 'x')).mockResolvedValueOnce(result)
    const { phase, overwriteIds, takeFromFile, start } = await previewed()
    takeFromFile(VALUES_ID, true)

    await start()
    expect(phase.value).toMatchObject({ kind: 'previewing', failure: { message: 'Disk full.', answered: true } })
    expect(overwriteIds.value).toEqual([VALUES_ID])

    await start()
    expect(phase.value.kind).toBe('done')
    expect(vi.mocked(api.importPrinciples).mock.calls[1]).toEqual(vi.mocked(api.importPrinciples).mock.calls[0])
  })

  it('does not say that nothing was written when no answer came', async () => {
    vi.mocked(api.importPrinciples).mockRejectedValue(new ApiError(0, 'Failed to fetch', 'x'))
    const { phase, start } = await previewed()

    await start()

    expect(phase.value).toMatchObject({ kind: 'previewing', failure: { answered: false } })
  })

  it('sends the import once and lets nothing else in while it writes', async () => {
    vi.mocked(api.importPrinciples).mockReturnValue(new Promise(() => undefined))
    const { phase, read, chooseAnother, start } = await previewed()

    void start()
    void start()
    chooseAnother()
    await read([file])

    expect(phase.value.kind).toBe('importing')
    expect(api.importPrinciples).toHaveBeenCalledTimes(1)
    expect(api.previewPrincipleImport).toHaveBeenCalledTimes(1)
  })
})
