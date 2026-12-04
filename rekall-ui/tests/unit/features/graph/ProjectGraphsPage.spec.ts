import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ProjectGraphsPage from '@/features/graph/components/ProjectGraphsPage.vue'
import * as graphsApi from '@/features/graph/api/deployment-graphs.api'
import { useDeploymentGraphsStore } from '@/features/graph/store/deploymentGraphs.store'
import type { Project } from '@/features/catalog/model/catalog'
import { aGraph, PROJECT } from './graph.fixtures'

vi.mock('@/features/graph/api/deployment-graphs.api')

const project = { id: PROJECT, companyId: 'c-1', title: 'Vega' } as unknown as Project

let wrapper: VueWrapper | null = null

async function page(graphs = [aGraph()], selectedId: string | null = null): Promise<VueWrapper> {
  vi.mocked(graphsApi.fetchDeploymentGraphs).mockResolvedValue(graphs)
  await useDeploymentGraphsStore().load(PROJECT)
  wrapper = mount(ProjectGraphsPage, { props: { project, selectedId: selectedId as never, settingUp: false }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

beforeEach(() => setActivePinia(createPinia()))

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

describe('the deployment page', () => {
  it('invites the first graph once, in the canvas, with the one amber key', async () => {
    const view = await page([])

    const invite = view.get('[data-testid="graph-invite"]')
    expect(invite.text()).toContain('No deployment graph yet')
    expect(view.findAll('[data-testid="graph-invite"]')).toHaveLength(1)
    await invite.get('[data-testid="graph-invite-accept"]').trigger('click')
    expect(view.emitted('setup')).toHaveLength(1)
  })

  it('asks for a pick, not for a new graph, when graphs exist and none is open', async () => {
    const view = await page()

    expect(view.find('[data-testid="graph-invite"]').exists()).toBe(false)
    expect(view.get('[data-testid="graphs-none"]').text()).toContain('Pick a graph')
  })
})
