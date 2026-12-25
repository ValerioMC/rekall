import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ApiError } from '@/api/client'
import { guardStrayFileDrops } from '@/common/shell/stray-file-drop'
import * as api from '@/features/principles/api/principles.api'
import ImportPrinciplesDialog from '@/features/principles/components/ImportPrinciplesDialog.vue'
import type { PrincipleImportPreview, PrincipleImportResult } from '@/features/principles/model/principles'
import { VALUES_ID, VEGA_ID } from './principle-fixtures'
import { importPreview, importSource, sameEntry } from './principle-import-fixtures'

vi.mock('@/features/principles/api/principles.api')
vi.mock('@/components/ui/AsyncMarkdownEditor', () => ({
  AsyncMarkdownEditor: { props: ['modelValue'], template: '<div data-testid="md-read">{{ modelValue }}</div>' }
}))

const file = new File(['{}'], 'rekall-vrust-principles.json')
const result: PrincipleImportResult = {
  added: 1,
  rewritten: 1,
  kept: 1,
  principles: { setIds: [], principleIds: [], leftOutIds: [], groups: [], totalCharacters: 0 }
}

let wrapper: VueWrapper

function open(): void {
  wrapper = mount(ImportPrinciplesDialog, { props: { project: { id: VEGA_ID, title: 'Vega' } }, attachTo: document.body })
}

async function choose(chosen = file): Promise<void> {
  const field = wrapper.get('[data-testid="import-file"]')
  Object.defineProperty(field.element, 'files', { value: [chosen], configurable: true })
  await field.trigger('change')
  await flushPromises()
}

async function openOn(preview: PrincipleImportPreview): Promise<void> {
  vi.mocked(api.previewPrincipleImport).mockResolvedValue(preview)
  open()
  await choose()
}

function get(testid: string) {
  return wrapper.get(`[data-testid="${testid}"]`)
}

function has(testid: string): boolean {
  return wrapper.find(`[data-testid="${testid}"]`).exists()
}

function dragEvent(name: string, files: readonly File[]): DragEvent {
  const event = new Event(name, { bubbles: true, cancelable: true }) as DragEvent
  Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], files, dropEffect: 'none' } })
  return event
}

describe('ImportPrinciplesDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  afterEach(() => wrapper.unmount())

  it('keeps every text here until one is taken, and sends only the taken ones', async () => {
    vi.mocked(api.importPrinciples).mockResolvedValue(result)
    await openOn(importPreview())

    expect((get(`import-keep-${VALUES_ID}`).element as HTMLInputElement).checked).toBe(true)
    expect(get('import-line').text()).toBe('Adds 1, rewrites 0. Vega will follow 3 principles.')
    expect(get(`import-impact-${VALUES_ID}`).text()).toContain('Orion')

    await get(`import-take-${VALUES_ID}`).trigger('change')
    expect(get('import-line').text()).toContain('rewrites 1')
    await get('import-submit').trigger('click')
    await flushPromises()

    expect(api.importPrinciples).toHaveBeenCalledWith(VEGA_ID, { file: '{}', overwriteIds: [VALUES_ID] })
    expect(get('import-rewritten').text()).toContain('Return errors as values, for Orion and Lyra too')
  })

  it('goes back to the text here when a taken one is put back', async () => {
    vi.mocked(api.importPrinciples).mockResolvedValue({ ...result, rewritten: 0 })
    await openOn(importPreview())

    await get(`import-take-${VALUES_ID}`).trigger('change')
    await get(`import-keep-${VALUES_ID}`).trigger('change')
    await get('import-submit').trigger('click')

    expect(api.importPrinciples).toHaveBeenCalledWith(VEGA_ID, { file: '{}', overwriteIds: [] })
  })

  it('says what is created and what applies beyond the file', async () => {
    await openOn(
      importPreview({ newLanguages: ['SQL'], newTopics: ['Persistence'], sources: [importSource({ applyingBeyondFile: 3 })] })
    )

    expect(get('import-creates').text()).toBe('Creates the language SQL and the topic Persistence.')
    expect(get('import-beyond-Rust/').text()).toBe('Rust here holds 3 more principles. They will apply to Vega too, because Rust is taken whole.')
  })

  it('tells a file with nothing new from one that changes what the project follows', async () => {
    const same = [importSource({ principles: [sameEntry] })]
    await openOn(importPreview({ sources: same, changesChoice: false }))
    expect(has('import-nothing')).toBe(true)
    expect(has('import-submit')).toBe(false)
    wrapper.unmount()

    await openOn(importPreview({ sources: same, changesChoice: true }))
    expect(has('import-nothing')).toBe(false)
    expect(get('import-submit').attributes('disabled')).toBeUndefined()
  })

  it('shows the message of a refusal and still takes another file, the same one included', async () => {
    vi.mocked(api.previewPrincipleImport).mockRejectedValueOnce(new ApiError(400, 'This file was written by a newer Rekall.', 'x'))
    open()
    await choose()
    expect(get('import-refusal').text()).toContain('This file was written by a newer Rekall.')
    expect(get('import-refusal').text()).toContain('Update this Rekall')
    expect((get('import-file').element as HTMLInputElement).value).toBe('')

    vi.mocked(api.previewPrincipleImport).mockResolvedValue(importPreview())
    await choose()
    expect(has('import-refusal')).toBe(false)
    expect(has('import-strata')).toBe(true)
  })

  it('takes a dropped file before the window refuses it', async () => {
    vi.mocked(api.previewPrincipleImport).mockResolvedValue(importPreview())
    const lift = guardStrayFileDrops(window)
    open()

    const hover = dragEvent('dragover', [])
    get('import-tray').element.dispatchEvent(hover)
    expect(hover.dataTransfer?.dropEffect).toBe('copy')
    get('import-tray').element.dispatchEvent(dragEvent('drop', [file]))
    await flushPromises()

    expect(api.previewPrincipleImport).toHaveBeenCalledWith(VEGA_ID, '{}')
    const late = dragEvent('dragover', [])
    get('import-strata').element.dispatchEvent(late)
    expect(late.dataTransfer?.dropEffect).toBe('none')
    lift()
  })

  it('cannot be closed while it writes, and keeps the choices after a failure', async () => {
    let refuse: (failure: Error) => void = () => undefined
    vi.mocked(api.importPrinciples).mockReturnValue(new Promise((_resolve, reject) => (refuse = reject)))
    await openOn(importPreview())
    await get(`import-take-${VALUES_ID}`).trigger('change')
    await get('import-submit').trigger('click')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.get('[aria-label="Close"]').trigger('click')
    expect(wrapper.emitted('close')).toBeUndefined()
    expect(get('import-submit').attributes('disabled')).toBeDefined()

    refuse(new ApiError(500, 'The disk is full.', 'x'))
    await flushPromises()

    expect(get('import-failure').text()).toContain('nothing was written. The disk is full.')
    expect(get('import-submit').text()).toBe('Try again')
    expect((get(`import-take-${VALUES_ID}`).element as HTMLInputElement).checked).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('moves the focus with the phase', async () => {
    vi.mocked(api.importPrinciples).mockResolvedValue(result)
    vi.mocked(api.previewPrincipleImport).mockResolvedValue(importPreview())
    open()
    expect(document.activeElement).toBe(get('import-choose').element)

    await choose()
    await get('import-submit').trigger('click')
    await flushPromises()

    expect(document.activeElement).toBe(get('import-done').element)
  })
})
