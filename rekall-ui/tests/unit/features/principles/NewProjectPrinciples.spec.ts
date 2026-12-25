import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import NewProjectPrinciples from '@/features/principles/components/NewProjectPrinciples.vue'
import * as api from '@/features/principles/api/principles.api'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { useToastStore } from '@/stores/toast.store'
import type { PrincipleSetId } from '@/model/branded'
import { GENERAL_ID, RUST_ID, TAURI_ID, VEGA_ID, general, library, rust, topics } from './principle-fixtures'

vi.mock('@/features/principles/api/principles.api')

const chosen = ref<readonly PrincipleSetId[]>([])

async function mountField() {
  const field = ref<InstanceType<typeof NewProjectPrinciples> | null>(null)
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(NewProjectPrinciples, {
          ref: field,
          modelValue: chosen.value,
          'onUpdate:modelValue': (next: readonly PrincipleSetId[]) => (chosen.value = next)
        })
    })
  )
  await flushPromises()
  return { wrapper, field }
}

type Field = Awaited<ReturnType<typeof mountField>>['wrapper']

async function set(wrapper: Field, id: string, on: boolean) {
  await wrapper.get(`[data-testid="new-project-set-${id}"] input`).setValue(on)
}

describe('NewProjectPrinciples', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    chosen.value = []
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue(library)
    vi.mocked(api.fetchPrincipleTopics).mockResolvedValue(topics)
  })

  it('offers frameworks once their language is chosen, and drops them with it', async () => {
    const { wrapper } = await mountField()
    expect(wrapper.find(`[data-testid="new-project-set-${TAURI_ID}"]`).exists()).toBe(false)

    await set(wrapper, RUST_ID, true)
    await set(wrapper, TAURI_ID, true)
    expect(chosen.value).toEqual([GENERAL_ID, RUST_ID, TAURI_ID])
    expect(wrapper.get('[data-testid="new-project-sum"]').text()).toContain('will receive 4 principles')

    await set(wrapper, RUST_ID, false)
    expect(chosen.value).toEqual([GENERAL_ID])
  })

  it('ticks General once the library is read', async () => {
    const { wrapper } = await mountField()

    expect(chosen.value).toEqual([GENERAL_ID])
    expect(wrapper.get('[data-testid="new-project-sum"]').text()).toContain('will receive 1 principle,')
  })

  it('leaves General unticked while it holds nothing', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([{ ...general, principles: [] }, rust])

    await mountField()

    expect(chosen.value).toEqual([])
  })

  it('never ticks General again after the person unticks it', async () => {
    const { wrapper } = await mountField()
    await set(wrapper, GENERAL_ID, false)

    await usePrincipleLibraryStore().load()
    await flushPromises()

    expect(chosen.value).toEqual([])
  })

  it('is not shown when the library cannot be read', async () => {
    vi.mocked(api.fetchPrincipleSets).mockRejectedValue(new Error('down'))

    const { wrapper } = await mountField()

    expect(wrapper.find('[data-testid="new-project-principles"]').exists()).toBe(false)
  })

  it('takes the chosen ones whole for the created project', async () => {
    const { wrapper, field } = await mountField()
    await set(wrapper, GENERAL_ID, false)
    await field.value!.apply(VEGA_ID)
    expect(api.replaceProjectPrinciplesAdoption).not.toHaveBeenCalled()

    await set(wrapper, RUST_ID, true)
    await field.value!.apply(VEGA_ID)

    expect(api.replaceProjectPrinciplesAdoption).toHaveBeenCalledWith(VEGA_ID, { setIds: [RUST_ID], principleIds: [], leftOutIds: [] })
  })

  it('says the project has no principles when the choice is refused', async () => {
    vi.mocked(api.replaceProjectPrinciplesAdoption).mockRejectedValue(new Error('refused'))
    const { wrapper, field } = await mountField()
    await set(wrapper, RUST_ID, true)

    await expect(field.value!.apply(VEGA_ID)).resolves.toBeUndefined()

    expect(useToastStore().toasts[0]?.message).toContain('created without principles')
  })
})
