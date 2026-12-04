import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import ProjectClaimsPane from '@/features/project/components/ProjectClaimsPane.vue'
import * as catalogApi from '@/features/catalog/api/catalog.api'
import { useConsoleStore } from '@/stores/console.store'
import type { Project } from '@/features/catalog/model/catalog'

vi.mock('@/features/catalog/api/catalog.api')

const PROJECT = 'project-vega' as Project['id']
const vega = { id: PROJECT, label: 'vega', title: 'Vega', autoApproveSteps: false } as unknown as Project

const APPROVE_SWITCH = '[data-testid="auto-approve-steps-switch"] [role="switch"]'

let pinia: Pinia

function render() {
  const store = useConsoleStore()
  store.projects = [vega]
  const Host = {
    components: { ProjectClaimsPane },
    setup: () => ({ store }),
    template: '<ProjectClaimsPane :project="store.projects[0]" />'
  }
  return mount(Host, { global: { plugins: [pinia], stubs: { ProjectChecksEditor: true } } })
}

beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
  vi.resetAllMocks()
})

describe('the claim settings of a project', () => {
  it('leaves claimed steps for review until switched on, and then saves it with the project', async () => {
    vi.mocked(catalogApi.updateProject).mockResolvedValue({ ...vega, autoApproveSteps: true })
    const pane = render()
    expect(pane.get(APPROVE_SWITCH).attributes('aria-checked')).toBe('false')

    await pane.get(APPROVE_SWITCH).trigger('click')
    await flushPromises()

    expect(catalogApi.updateProject).toHaveBeenCalledWith(PROJECT, expect.objectContaining({ autoApproveSteps: true }))
    expect(pane.get(APPROVE_SWITCH).attributes('aria-checked')).toBe('true')
  })

  it('keeps the choice out of the other saves of the project, which keeps it', async () => {
    vi.mocked(catalogApi.updateProject).mockResolvedValue(vega)
    render()

    await useConsoleStore().saveProjectMainBranch(PROJECT, 'main')

    expect(vi.mocked(catalogApi.updateProject).mock.calls[0]?.[1].autoApproveSteps).toBeUndefined()
  })
})
