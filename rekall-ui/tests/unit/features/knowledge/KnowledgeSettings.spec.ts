import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import KnowledgeSettings from '@/features/knowledge/components/KnowledgeSettings.vue'
import * as catalogApi from '@/features/catalog/api/catalog.api'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import type { Project } from '@/features/catalog/model/catalog'
import { PROJECT } from './knowledge-fixtures'

vi.mock('@/features/catalog/api/catalog.api')

const vega = { id: PROJECT, label: 'vega', title: 'Vega', knowledgeProposals: true } as unknown as Project

let pinia: Pinia

function render() {
  const store = useConsoleStore()
  store.projects = [vega]
  const Host = {
    components: { KnowledgeSettings },
    setup: () => ({ store }),
    template: '<KnowledgeSettings :project="store.projects[0]" />'
  }
  return mount(Host, { global: { plugins: [pinia] } })
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
})

describe('the knowledge settings of a project', () => {
  it('saves the switch with the project, which then stays as saved', async () => {
    vi.mocked(catalogApi.updateProject).mockResolvedValue({ ...vega, knowledgeProposals: false })
    const pane = render()
    const toggle = pane.get('[role="switch"]')
    expect(toggle.attributes('aria-checked')).toBe('true')

    await toggle.trigger('click')
    await flushPromises()

    expect(catalogApi.updateProject).toHaveBeenCalledWith(PROJECT, expect.objectContaining({ knowledgeProposals: false }))
    expect(pane.get('[role="switch"]').attributes('aria-checked')).toBe('false')
    expect(useToastStore().toasts[0]?.message).toBe('Saved')
  })

  it('goes back to the saved choice when the save is refused', async () => {
    vi.mocked(catalogApi.updateProject).mockRejectedValue(new Error('Refused'))
    const pane = render()

    await pane.get('[role="switch"]').trigger('click')
    await flushPromises()

    expect(pane.get('[role="switch"]').attributes('aria-checked')).toBe('true')
    expect(useToastStore().toasts[0]?.message).toBe('Refused')
  })

  it('leaves the choice out of the other saves of the project, which keeps it', async () => {
    vi.mocked(catalogApi.updateProject).mockResolvedValue(vega)
    render()

    await useConsoleStore().saveProjectMainBranch(PROJECT, 'main')

    expect(vi.mocked(catalogApi.updateProject).mock.calls[0]?.[1].knowledgeProposals).toBeUndefined()
  })
})
