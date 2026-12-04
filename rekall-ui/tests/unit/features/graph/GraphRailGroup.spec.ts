import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import GraphRailGroup from '@/features/graph/components/GraphRailGroup.vue'
import { aGraph } from './graph.fixtures'

function group(props: Partial<InstanceType<typeof GraphRailGroup>['$props']> = {}) {
  return mount(GraphRailGroup, {
    props: { graphs: [], selectedId: null, settingUp: false, loading: false, ...props }
  })
}

describe('GraphRailGroup', () => {
  it('says none yet beside the canvas that invites the first graph, and starts one from the plus key', async () => {
    const wrapper = group()

    expect(wrapper.find('[data-testid="rail-graphs-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="graph-invite"]').exists()).toBe(false)
    await wrapper.find('[data-testid="rail-new-graph"]').trigger('click')
    expect(wrapper.emitted('setup')).toHaveLength(1)
  })

  it('lists the graphs with whether each can run, marking the one open', async () => {
    const stuck = aGraph({ id: 'g-2' as never, title: 'Draft', problem: 'never reaches it' })
    const wrapper = group({ graphs: [aGraph(), stuck], selectedId: aGraph().id })

    expect(wrapper.find('[data-testid="graph-invite"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="rail-graph-g-1"]').attributes('aria-current')).toBe('page')
    expect(wrapper.find('[data-testid="rail-graph-g-1"]').text()).toContain('2 steps · ready')
    expect(wrapper.find('[data-testid="rail-graph-g-2"]').text()).toContain("can't run yet")
    await wrapper.find('[data-testid="rail-graph-g-2"]').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['g-2']])
  })
})
