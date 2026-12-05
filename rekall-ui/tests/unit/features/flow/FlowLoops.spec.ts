import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import FlowCanvas from '@/features/flow/components/FlowCanvas.vue'
import FlowNode from '@/features/flow/components/FlowNode.vue'
import { layoutFlow, NODE_WIDTH } from '@/features/flow/lib/flow-layout'
import { loopRegions } from '@/features/flow/lib/loop-regions'
import { readFlow } from '@/features/flow/lib/step-flow'
import type { TaskStepId } from '@/model/branded'
import { flowStep, releaseFlow, route, visit } from './flow.fixtures'

function canvas(props: Record<string, unknown> = {}) {
  return mount(FlowCanvas, { props: { flow: readFlow(releaseFlow()), selectedId: null, ...props } })
}

function routeGroup(wrapper: ReturnType<typeof canvas>, key: string) {
  return wrapper.get(`path[id="flow-route-${key}"]`).element.parentElement!
}

describe('a loop on the flow canvas', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('draws the route that went back as a return, and no forward route', () => {
    const wrapper = canvas()

    expect(routeGroup(wrapper, 'fix-fixed').getAttribute('class')).toContain('flow-route-return')
    for (const key of ['build-built', 'deploy-deployed', 'test-app-error']) {
      expect(routeGroup(wrapper, key).getAttribute('class')).not.toContain('flow-route-return')
    }
  })

  it('holds the steps of a loop in a plate that counts the returns', () => {
    const wrapper = canvas()

    expect(wrapper.findAll('[data-testid="flow-loop"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="flow-loop-caption"]').text()).toContain('×1')
    expect(wrapper.get('[data-testid="flow-loop"]').attributes('aria-label')).toBe(
      'The work went back 1 time between these steps'
    )
  })

  it('draws no plate on a flow that never went back', () => {
    const forward = releaseFlow().filter((step) => step.id !== 'fix')

    expect(canvas({ flow: readFlow(forward) }).find('[data-testid="flow-loop"]').exists()).toBe(false)
  })

  it('quiets the steps, routes and plates a lit departure does not touch', () => {
    const wrapper = canvas({ lit: new Set(['deploy', 'fix'] as TaskStepId[]) })
    const nodes = wrapper.findAll('[data-testid="flow-node"]')
    const quietSteps = nodes.filter((node) => node.element.parentElement!.className.includes('flow-node-dim'))

    expect(quietSteps.map((node) => node.attributes('data-step-id')).sort()).toEqual(['build', 'ship', 'test'])
    expect(routeGroup(wrapper, 'fix-fixed').getAttribute('class')).not.toContain('flow-route-quiet')
    expect(routeGroup(wrapper, 'build-built').getAttribute('class')).toContain('flow-route-quiet')
    expect(wrapper.get('[data-testid="flow-loop"]').classes()).not.toContain('flow-loop-quiet')
  })

  it('quiets nothing while no departure is lit', () => {
    const wrapper = canvas()

    expect(wrapper.html()).not.toContain('flow-node-dim')
    expect(wrapper.html()).not.toContain('flow-route-quiet')
  })

  it('leaves a route that goes back up the flow by the left of its steps', () => {
    const layout = layoutFlow(releaseFlow())
    const back = layout.routes.find((placed) => placed.key === 'fix-fixed')!
    const leftmost = Math.min(...[...layout.nodes.values()].map((box) => box.x))

    expect(Math.min(...back.points.map((point) => point.x))).toBeLessThan(leftmost)
    expect(back.points[0]!.x).toBe(layout.nodes.get('fix' as never)!.x)
    expect(back.labelAt.x).toBeLessThan(leftmost)
  })

  it('draws the plate round the two steps and the pill on the way back', () => {
    const layout = layoutFlow(releaseFlow())
    const [region] = loopRegions(layout, new Map([['fix-fixed' as never, 1]]))

    expect(region!.steps).toEqual(['deploy', 'fix'])
    expect(region!.box.width).toBeGreaterThan(NODE_WIDTH)
    expect(region!.box.x).toBeLessThan(layout.nodes.get('deploy' as never)!.x)
  })

  it('draws no plate for steps standing further apart than a window, only the route', () => {
    const layout = layoutFlow(releaseFlow())
    const far = { ...layout, nodes: new Map([...layout.nodes, ['fix' as never, { x: 4000, y: 0, width: NODE_WIDTH, height: 76 }]]) }

    expect(loopRegions(far, new Map([['fix-fixed' as never, 1]]))).toEqual([])
  })
})

describe('a long flow that went back', () => {
  beforeEach(() => setActivePinia(createPinia()))

  function longFlow() {
    const ids = Array.from({ length: 14 }, (_, place) => `s${place}`)
    return ids.map((id, place) => {
      const links = [route(id, ids[place + 1] ?? null, 'next'), ...(place === 11 ? [route(id, 's2', 'fail')] : [])]
      const visits = [visit(id, place + 1, place === 11 ? 'fail' : 'next', place === 13)]
      return flowStep(id, place, place === 13 ? 'RUNNING' : 'DONE', links, [
        ...visits,
        ...(place === 2 ? [visit(id, 20, 'next')] : [])
      ])
    })
  }

  it('wraps into columns and keeps every plate inside the size the canvas allows', () => {
    const flow = readFlow(longFlow())
    const layout = layoutFlow(flow.steps, new Map(), true)
    const regions = loopRegions(layout, flow.laps)

    expect(flow.returns).toBe(1)
    for (const region of regions) {
      expect(region.box.width).toBeLessThanOrEqual(720 + 28 * 2)
      expect(region.box.height).toBeLessThanOrEqual(520 + 14 * 2 + 22)
    }
    expect(canvas({ flow }).findAll('[data-testid="flow-node"]')).toHaveLength(14)
  })
})

describe('a step that was sent back, on the flow canvas', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('shows a notch for every pass, the sent-back ones first and the accepted one last', () => {
    const sentBackTwice = {
      ...flowStep('fix', 3, 'DONE'),
      passes: [
        { detailMarkdown: null, sentBackAt: '2026-10-01T10:00:00Z' },
        { detailMarkdown: null, sentBackAt: '2026-10-01T11:00:00Z' }
      ]
    }
    const wrapper = mount(FlowNode, {
      props: { step: sentBackTwice, box: { x: 0, y: 0, width: NODE_WIDTH, height: 76 }, current: false, selected: false }
    })

    expect(wrapper.findAll('[data-pass]').map((notch) => notch.attributes('data-pass'))).toEqual([
      'sent-back',
      'sent-back',
      'accepted'
    ])
    expect(wrapper.get('[data-testid="flow-node"]').attributes('aria-label')).toContain('3 passes, 2 sent back')
  })

  it('shows no notch on a step accepted first time, and a diamond only where the plan departed', () => {
    const plain = mount(FlowNode, {
      props: { step: flowStep('fix', 3, 'DONE'), box: { x: 0, y: 0, width: NODE_WIDTH, height: 76 }, current: false, selected: false }
    })
    const deviated = mount(FlowNode, {
      props: { step: flowStep('fix', 3, 'DONE'), box: { x: 0, y: 0, width: NODE_WIDTH, height: 76 }, current: false, selected: false, deviated: true }
    })

    expect(plain.find('[data-testid="flow-node-passes"]').exists()).toBe(false)
    expect(plain.find('[data-testid="flow-node-deviation"]').exists()).toBe(false)
    expect(deviated.find('[data-testid="flow-node-deviation"]').exists()).toBe(true)
    expect(deviated.get('[data-testid="flow-node"]').attributes('aria-label')).toContain('the plan departed from here')
  })

  it('folds a long history into the last notches and a count', () => {
    const many = {
      ...flowStep('fix', 3, 'DONE'),
      passes: Array.from({ length: 8 }, (_, place) => ({ detailMarkdown: null, sentBackAt: `2026-10-01T1${place}:00:00Z` }))
    }
    const wrapper = mount(FlowNode, {
      props: { step: many, box: { x: 0, y: 0, width: NODE_WIDTH, height: 76 }, current: false, selected: false }
    })

    expect(wrapper.findAll('[data-pass]')).toHaveLength(5)
    expect(wrapper.get('[data-testid="flow-node-passes"]').text()).toContain('+4')
  })
})
