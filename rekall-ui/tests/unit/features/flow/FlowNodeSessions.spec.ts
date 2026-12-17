import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { setPreferredProvider } from '@/common/config/session-launch'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import FlowCanvas from '@/features/flow/components/FlowCanvas.vue'
import { layoutFlow, NODE_HEIGHT } from '@/features/flow/lib/flow-layout'
import { sessionBounds, sessionRegions } from '@/features/flow/lib/session-regions'
import { readFlow } from '@/features/flow/lib/step-flow'
import type { TaskStep } from '@/features/steps/model/task-step'
import { flowStep, releaseFlow } from './flow.fixtures'

function canvasOf(steps: TaskStep[]) {
  return mount(FlowCanvas, { props: { flow: readFlow(steps), selectedId: null } })
}

function nodeOf(canvas: ReturnType<typeof canvasOf>, stepId: string) {
  return canvas.get(`[data-testid="flow-node"][data-step-id="${stepId}"]`)
}

function releaseFlowWithSessionAtTest(provider: SessionProvider | null = null): TaskStep[] {
  return releaseFlow().map((step) =>
    step.id === 'test' ? { ...step, startsSession: true, sessionProvider: provider } : step
  )
}

describe('the session regions and marks on the flow canvas', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    setPreferredProvider('CLAUDE')
  })

  it('draws a Session 1 region and bar pill even when the task runs in one session', () => {
    const steps = [flowStep('build', 0, 'DONE'), flowStep('deploy', 1, 'OPEN'), flowStep('verify', 2, 'OPEN')]
    const canvas = canvasOf(steps)

    const regions = canvas.findAll('[data-testid="flow-session-region"]')
    expect(regions).toHaveLength(1)
    expect(regions[0]!.get('[data-testid="flow-session-region-header"]').text()).toContain('Session 1')
    expect(regions[0]!.get('[data-testid="flow-session-region-tally"]').text()).toBe('1/3')

    const pills = canvas.findAll('[data-testid="flow-session-pill"]')
    expect(pills).toHaveLength(1)
    expect(pills[0]!.text()).toContain('Session 1')

    expect(canvas.find('[data-testid="flow-node-session"]').exists()).toBe(false)
    expect(nodeOf(canvas, 'build').attributes('aria-label')).not.toContain('session')
    expect(nodeOf(canvas, 'build').element.parentElement!.style.height).toBe(`${NODE_HEIGHT}px`)
  })

  it('groups every session including Session 1 into its own region and lists them in the session bar', () => {
    const steps: TaskStep[] = [
      { ...flowStep('build', 0, 'DONE'), sessionProvider: 'CODEX' },
      flowStep('deploy', 1, 'DONE'),
      { ...flowStep('test', 2, 'OPEN'), startsSession: true, sessionProvider: 'ANTIGRAVITY' },
      flowStep('ship', 3, 'OPEN')
    ]
    const canvas = canvasOf(steps)

    const regions = canvas.findAll('[data-testid="flow-session-region"]')
    expect(regions).toHaveLength(2)
    expect(regions[0]!.get('[data-testid="flow-session-region-header"]').text()).toContain('Session 1')
    expect(regions[0]!.get('[data-testid="flow-session-region-provider"]').text()).toBe('Codex')
    expect(regions[1]!.get('[data-testid="flow-session-region-header"]').text()).toContain('Session 2')
    expect(regions[1]!.get('[data-testid="flow-session-region-provider"]').text()).toBe('Antigravity')

    const pills = canvas.findAll('[data-testid="flow-session-pill"]')
    expect(pills.map((pill) => pill.attributes('data-session'))).toEqual(['1', '2'])
  })

  it('falls back to the preferred provider for an unstarted session with no stored provider', () => {
    setPreferredProvider('CODEX')
    const steps = [
      flowStep('first', 0, 'OPEN'),
      { ...flowStep('second', 1, 'OPEN'), startsSession: true }
    ]
    const canvas = canvasOf(steps)

    const regions = canvas.findAll('[data-testid="flow-session-region"]')
    expect(regions[0]!.get('[data-testid="flow-session-region-provider"]').text()).toBe('Codex')
    expect(regions[1]!.get('[data-testid="flow-session-region-provider"]').text()).toBe('Codex')
  })

  it('gives every step in a multi-session flow a session chip and uniform node height', () => {
    const canvas = canvasOf(releaseFlowWithSessionAtTest())

    expect(nodeOf(canvas, 'build').get('[data-testid="flow-node-session"]').text()).toBe('S1')
    expect(nodeOf(canvas, 'test').get('[data-testid="flow-node-session"]').text()).toBe('S2')
    expect(nodeOf(canvas, 'ship').get('[data-testid="flow-node-session"]').text()).toBe('S2')
    expect(nodeOf(canvas, 'build').attributes('style')).not.toBe(nodeOf(canvas, 'ship').attributes('style'))
    expect(nodeOf(canvas, 'test').element.parentElement!.style.height).toBe(`${NODE_HEIGHT}px`)
  })

  it('says the session in the aria-label of each node in a multi-session flow', () => {
    const canvas = canvasOf(releaseFlowWithSessionAtTest())

    expect(nodeOf(canvas, 'test').attributes('aria-label')).toContain('session 2, opens a new session')
    expect(nodeOf(canvas, 'fix').attributes('aria-label')).toContain(
      'session 2, shares the session of the step before'
    )
    expect(nodeOf(canvas, 'build').attributes('aria-label')).toContain('session 1, where the checklist begins')
  })

  it('focuses a session and dims the others when its pill is clicked in the session bar', async () => {
    const canvas = canvasOf(releaseFlowWithSessionAtTest())
    const session2Pill = canvas.get('[data-testid="flow-session-pill"][data-session="2"]')

    await session2Pill.trigger('click')

    expect(session2Pill.attributes('aria-pressed')).toBe('true')
    const regions = canvas.findAll('[data-testid="flow-session-region"]')
    expect(regions[0]!.classes()).toContain('flow-session-region-quiet')
    expect(regions[1]!.classes()).toContain('flow-session-region-focused')
    expect(nodeOf(canvas, 'build').element.parentElement!.classList.contains('flow-node-dim')).toBe(true)
    expect(nodeOf(canvas, 'test').element.parentElement!.classList.contains('flow-node-dim')).toBe(false)

    await session2Pill.trigger('click')
    expect(session2Pill.attributes('aria-pressed')).toBe('false')
    expect(nodeOf(canvas, 'build').element.parentElement!.classList.contains('flow-node-dim')).toBe(false)
  })
})

describe('session region clustering across wrapped columns', () => {
  it('splits a session spanning two columns into separate continuation plates', () => {
    const steps = Array.from({ length: 10 }, (_, index) => flowStep(`s${index}`, index))
    const flow = readFlow(steps)
    const layout = layoutFlow(flow.steps, new Map(), true, 'drawn')

    const regions = sessionRegions(flow, layout, 'CLAUDE')
    expect(regions.length).toBeGreaterThan(1)
    expect(regions[0]!.part).toBe(1)
    expect(regions[1]!.part).toBe(2)
    expect(sessionBounds(regions, 1)).not.toBeNull()
  })
})
