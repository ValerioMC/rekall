import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ManageLibrary from '@/features/principles/components/ManageLibrary.vue'
import * as api from '@/features/principles/api/principles.api'
import { ApiError } from '@/api/client'
import { usePrincipleLibraryStore } from '@/features/principles/store/principleLibrary.store'
import { ERRORS_ID, GENERAL_ID, MODULES_ID, RUST_ID, SQL_ID, TAURI_ID, general, library, set, topics, vegaWhole } from './principle-fixtures'

vi.mock('@/features/principles/api/principles.api')

async function mountManage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p(.*)*', name: 'principles', component: { template: '<div />' } }]
  })
  const store = usePrincipleLibraryStore()
  await store.load()
  const wrapper = mount(
    {
      components: { ManageLibrary },
      setup: () => ({ store }),
      template: '<ManageLibrary :languages="store.languages" :topics="store.topics" />'
    },
    { attachTo: document.body, global: { plugins: [router], stubs: { teleport: true } } }
  )
  await flushPromises()
  return wrapper
}

type Manage = Awaited<ReturnType<typeof mountManage>>

function row(wrapper: Manage, id: string) {
  return wrapper.get(`[data-testid="manage-set-${id}"]`)
}

enableAutoUnmount(afterEach)

describe('ManageLibrary', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue(library)
    vi.mocked(api.fetchPrincipleTopics).mockResolvedValue(topics)
  })

  it('refuses to move or delete a language that holds frameworks, and says which', async () => {
    const wrapper = await mountManage()
    const reason = '‘Rust’ still holds 2 frameworks: REST interface and Tauri. Move or delete them first.'

    expect(row(wrapper, RUST_ID).get('[data-testid="set-move-refused"]').attributes('title')).toBe(reason)
    expect(row(wrapper, RUST_ID).get('[data-testid="set-delete-refused"]').attributes('aria-disabled')).toBe('true')
    await row(wrapper, RUST_ID).get('[data-testid="set-delete-refused"]').trigger('click')

    expect(wrapper.get('[data-testid="set-held-reason"]').text()).toBe(reason)
    expect(api.deletePrincipleSet).not.toHaveBeenCalled()
  })

  it('lets only the description of General change', async () => {
    vi.mocked(api.updatePrincipleSet).mockResolvedValue({ ...general, description: 'Rules for all code' })
    const wrapper = await mountManage()

    expect(row(wrapper, GENERAL_ID).findAll('button').map((button) => button.attributes('title'))).toEqual(['Edit description'])
    await row(wrapper, GENERAL_ID).get('[data-testid="set-edit"]').trigger('click')
    expect(wrapper.find('[data-testid="set-dialog-name"]').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get('[data-testid="set-dialog-description"]').element)
    await wrapper.get('[data-testid="set-dialog-description"]').setValue('Rules for all code')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.updatePrincipleSet).toHaveBeenCalledWith(GENERAL_ID, { description: 'Rules for all code' })
    expect(row(wrapper, GENERAL_ID).text()).toContain('Rules for all code')
  })

  it('does not offer General as a language to move under', async () => {
    const wrapper = await mountManage()

    await row(wrapper, TAURI_ID).get('[data-testid="set-move"]').trigger('click')

    const offered = row(wrapper, TAURI_ID).findAll('[data-testid="popover-menu-item"]').map((item) => item.text())
    expect(offered).toEqual(['SQL', 'Make it a language of its own'])
  })

  it('names the projects that lose principles before it deletes a language', async () => {
    vi.mocked(api.fetchPrincipleSets).mockResolvedValue([set({ id: SQL_ID, name: 'SQL', usedBy: [vegaWhole] })])
    const wrapper = await mountManage()

    await row(wrapper, SQL_ID).get('[data-testid="set-delete"]').trigger('click')

    expect(wrapper.get('[data-testid="set-delete-projects"]').text()).toContain('takes SQL whole')
    expect(wrapper.get('[data-testid="confirm-blast"]').text()).toBe('Vega loses them from its next session.')
  })

  it('moves a framework under another language', async () => {
    vi.mocked(api.movePrincipleSet).mockResolvedValue(set({ id: TAURI_ID, parentId: SQL_ID, name: 'Tauri' }))
    const wrapper = await mountManage()

    await row(wrapper, TAURI_ID).get('[data-testid="set-move"]').trigger('click')
    await row(wrapper, TAURI_ID)
      .findAll('[data-testid="popover-menu-item"]')
      .find((item) => item.text() === 'SQL')!
      .trigger('click')
    await flushPromises()

    expect(api.movePrincipleSet).toHaveBeenCalledWith(TAURI_ID, SQL_ID)
  })

  it('shows a taken name on the field and keeps the dialog', async () => {
    vi.mocked(api.createPrincipleSet).mockRejectedValue(new ApiError(409, 'A language called Rust already exists.', 'x'))
    const wrapper = await mountManage()

    await wrapper.get('[data-testid="manage-new-language"]').trigger('click')
    await wrapper.get('[data-testid="set-dialog-name"]').setValue('Rust')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBe('A language called Rust already exists.')
    expect((wrapper.get('[data-testid="set-dialog-name"]').element as HTMLInputElement).value).toBe('Rust')
  })

  it('moves a topic with its keys, sending the whole order', async () => {
    vi.mocked(api.reorderPrincipleTopics).mockResolvedValue([topics[1]!, topics[0]!])
    const wrapper = await mountManage()

    await wrapper.get(`[data-testid="manage-topic-${MODULES_ID}"] [data-testid="topic-down"]`).trigger('click')
    await flushPromises()

    expect(api.reorderPrincipleTopics).toHaveBeenCalledWith([ERRORS_ID, MODULES_ID])
  })

  it('deletes a topic into the one chosen', async () => {
    const wrapper = await mountManage()

    await wrapper.get(`[data-testid="manage-topic-${MODULES_ID}"] [data-testid="topic-delete"]`).trigger('click')
    expect(wrapper.text()).toContain('2 principles stay where they are written and move to another row.')
    await wrapper.get('[data-testid="topic-delete-target"] select').setValue(ERRORS_ID)
    await wrapper.findAll('button').find((button) => button.text() === 'Delete and move')!.trigger('click')
    await flushPromises()

    expect(api.deletePrincipleTopic).toHaveBeenCalledWith(MODULES_ID, ERRORS_ID)
  })

  it('keeps the last topic and says why', async () => {
    vi.mocked(api.fetchPrincipleTopics).mockResolvedValue([topics[0]!])
    const wrapper = await mountManage()

    expect(wrapper.get('[data-testid="topic-delete"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="last-topic-reason"]').text()).toContain('every principle needs one')
  })
})
