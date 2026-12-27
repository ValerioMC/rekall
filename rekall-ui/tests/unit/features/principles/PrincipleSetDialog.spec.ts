import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PrincipleSetDialog from '@/features/principles/components/PrincipleSetDialog.vue'
import * as api from '@/features/principles/api/principles.api'
import { ApiError } from '@/api/client'
import type { PrincipleSet } from '@/features/principles/model/principles'
import { general, library, set, TAURI_ID, topics } from './principle-fixtures'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'

vi.mock('@/features/principles/api/principles.api')

const rustWithFiles = set({ filePatterns: ['*.rs'] })
const tauri = set({ id: TAURI_ID, parentId: rustWithFiles.id, name: 'Tauri', filePatterns: [], packageNames: ['tauri'] })

async function mountDialog(props: { existing?: PrincipleSet; parent?: PrincipleSet }) {
  await usePrincipleLibraryStore().load()
  return mount(PrincipleSetDialog, { props, attachTo: document.body, global: { stubs: { teleport: true } } })
}

type Dialog = Awaited<ReturnType<typeof mountDialog>>

function written(wrapper: Dialog, field: string): string {
  return (wrapper.get(`[data-testid="set-dialog-${field}"]`).element as HTMLTextAreaElement).value
}

async function save(wrapper: Dialog): Promise<void> {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

enableAutoUnmount(afterEach)

describe('PrincipleSetDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([...library, tauri])
    vi.mocked(api.fetchPrincipleTopics).mockResolvedValue(topics)
    vi.mocked(api.updatePrincipleSet).mockResolvedValue(rustWithFiles)
    vi.mocked(api.createPrincipleSet).mockResolvedValue(rustWithFiles)
  })

  it('gives a language its files, one pattern a line, blank lines dropped', async () => {
    const wrapper = await mountDialog({ existing: rustWithFiles })
    expect(written(wrapper, 'files')).toBe('*.rs')
    expect(wrapper.find('[data-testid="set-dialog-packages"]').exists()).toBe(false)

    await wrapper.get('[data-testid="set-dialog-files"]').setValue('*.rs\n\n  Cargo.toml ')
    await save(wrapper)

    expect(api.updatePrincipleSet).toHaveBeenCalledWith(rustWithFiles.id, expect.objectContaining({ filePatterns: ['*.rs', 'Cargo.toml'] }))
  })

  it('gives a framework its packages too, and clears a list left empty', async () => {
    const wrapper = await mountDialog({ existing: tauri })
    expect(written(wrapper, 'packages')).toBe('tauri')
    expect(wrapper.text()).toContain('apply to every Rust file')

    await wrapper.get('[data-testid="set-dialog-packages"]').setValue('')
    await save(wrapper)

    expect(api.updatePrincipleSet).toHaveBeenCalledWith(TAURI_ID, expect.objectContaining({ filePatterns: [], packageNames: [] }))
  })

  it('leaves the lists out of a new set, so the server takes what its name is known for', async () => {
    const wrapper = await mountDialog({})

    await wrapper.get('[data-testid="set-dialog-name"]').setValue('Kotlin')
    await save(wrapper)

    expect(vi.mocked(api.createPrincipleSet).mock.calls[0]![0]).toStrictEqual({
      description: '',
      filePatterns: undefined,
      packageNames: undefined,
      name: 'Kotlin'
    })
  })

  it('has neither field on General', async () => {
    const wrapper = await mountDialog({ existing: general })

    expect(wrapper.find('[data-testid="set-dialog-files"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="set-dialog-packages"]').exists()).toBe(false)
  })

  it('shows a refused pattern beside the files until they are edited', async () => {
    const refusal = "'**/{migrations' is not a file pattern that can be read: unclosed alternate group."
    vi.mocked(api.updatePrincipleSet).mockRejectedValue(new ApiError(400, refusal, "c1"))
    const wrapper = await mountDialog({ existing: rustWithFiles })

    await save(wrapper)

    expect(wrapper.get('[role="alert"]').text()).toBe(refusal)
    expect(wrapper.get('[data-testid="set-dialog-files"]').attributes('aria-invalid')).toBe('true')
    await wrapper.get('[data-testid="set-dialog-files"]').setValue('*.rs')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })
})
