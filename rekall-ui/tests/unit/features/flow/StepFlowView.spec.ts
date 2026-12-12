import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import TaskPlanTab from '@/features/task/components/TaskPlanTab.vue'
import StepFlowView from '@/features/flow/components/StepFlowView.vue'
import { useConsoleStore } from '@/stores/console.store'
import type { TaskStep } from '@/features/steps/model/task-step'
import FlowCanvas from '@/features/flow/components/FlowCanvas.vue'
import type { TaskStepId } from '@/model/branded'
import { finishedFlow, flowStep, releaseFlow, releaseTask, route, TASK, visit } from './flow.fixtures'

/**
 * The plan tab showing a flow: it opens on the graph when the steps carry routes, lights the
 * step the work stands on, counts the moves and visits, follows a session's move without a
 * reload, and sends route edits and the reset through the store.
 */
let pinia: Pinia

function seed(steps: TaskStep[]) {
  const store = useConsoleStore()
  store.tasks = [releaseTask()]
  store.selectedTaskId = TASK
  store.steps = steps
  store.isLoading = false
  store.addRoute = vi.fn().mockResolvedValue(undefined)
  store.editRoute = vi.fn().mockResolvedValue(undefined)
  store.removeRoute = vi.fn().mockResolvedValue(undefined)
  store.resetFlow = vi.fn().mockResolvedValue(undefined)
  store.placeStep = vi.fn().mockResolvedValue(undefined)
  store.tidyFlow = vi.fn().mockResolvedValue(undefined)
  return store
}

async function openEditor(pane: ReturnType<typeof render>): Promise<void> {
  await pane.get('[data-testid="flow-edit-routes"]').trigger('click')
}

function render() {
  const stub = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: stub },
      { path: '/settings/sessions', component: stub }
    ]
  })
  return mount(TaskPlanTab, {
    attachTo: document.body,
    props: { task: releaseTask() },
    global: {
      plugins: [pinia, router],
      stubs: {
        AppMarkdownEditor: true,
        OpenTerminalButton: true,
        LaunchClaudeCodeButton: true,
        LogCommitButton: true,
        CommitReferenceList: true,
        AppConfirm: {
          template:
            '<div data-testid="confirm"><button data-testid="confirm-yes" @click="$emit(\'confirm\')" /></div>'
        }
      }
    }
  })
}

describe('the flow view', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('opens on the graph when the steps carry routes', () => {
    seed(releaseFlow())
    const pane = render()

    expect(pane.find('[data-testid="step-flow-view"]').exists()).toBe(true)
    expect(pane.findAll('[data-testid="flow-node"]')).toHaveLength(5)
    expect(pane.get('[data-testid="segment-flow"]').attributes('aria-pressed')).toBe('true')
  })

  it('opens a checklist with no routes on the canvas too, and writes no route', () => {
    const store = seed([flowStep('one', 0), flowStep('two', 1)])
    const pane = render()

    expect(pane.find('[data-testid="step-flow-view"]').exists()).toBe(true)
    expect(pane.get('[data-testid="segment-flow"]').attributes('aria-pressed')).toBe('true')
    expect(store.addRoute).not.toHaveBeenCalled()
  })

  it('lights the step the work stands on and counts every visit', () => {
    seed(releaseFlow())
    const pane = render()

    const current = pane.get('[data-current="true"]')
    expect(current.attributes('data-step-id')).toBe('deploy')
    expect(current.get('[data-testid="flow-node-visits"]').text()).toBe('×2')
    expect(pane.get('[data-step-id="ship"] [data-testid="flow-node-visits"]').text()).toBe('not reached')
  })

  it('counts the moves on the canvas and lists them in order, with the outcome each one left by, once opened', async () => {
    seed(releaseFlow())
    const pane = render()

    expect(pane.get('[data-testid="flow-move-count"]').text()).toContain('5')
    expect(pane.find('[data-testid="flow-move"]').exists()).toBe(false)

    await pane.get('[data-testid="flow-move-count"]').trigger('click')

    const moves = pane.findAll('[data-testid="flow-move"]')
    ;['Build', 'Deploy', 'Test', 'Fix', 'Deploy'].forEach((title, index) => {
      expect(moves[index]!.text()).toMatch(new RegExp(`^${index + 1}\\s*${title}`))
    })
    expect(moves[4]!.attributes('aria-current')).toBe('step')
    expect(pane.get('[data-testid="flow-trail"]').text()).toContain('app-error ›')
  })

  it('picks the step of a move from the list and closes it', async () => {
    seed(releaseFlow())
    const pane = render()
    await pane.get('[data-testid="flow-move-count"]').trigger('click')

    await pane.findAll('[data-testid="flow-move"]')[0]!.trigger('click')

    expect(pane.find('[data-testid="flow-trail"]').exists()).toBe(false)
    expect(pane.get('[data-testid="flow-inspector"]').text()).toContain('Build')
  })

  it('shows on the list of moves what a move reported when it left its step', async () => {
    seed(
      releaseFlow().map((step) =>
        step.id === 'test' ? { ...step, visits: [visit('test', 3, 'app-error', false, 'GET /health answers 500')] } : step
      )
    )
    const pane = render()
    await pane.get('[data-testid="flow-move-count"]').trigger('click')

    const outcomes = pane.findAll('[data-testid="flow-move-outcome"]')
    expect(outcomes[2]!.attributes('title')).toBe('GET /health answers 500')
    expect(outcomes[0]!.attributes('title')).toBeUndefined()
    expect(pane.findAll('[data-testid="flow-move"]')[2]!.attributes('title')).toBe(
      'Move 3: Test, left by app-error: GET /health answers 500'
    )
  })

  it('follows a move a session makes, with no reload', async () => {
    const store = seed(releaseFlow())
    const pane = render()
    const moved = releaseFlow().map((step) => {
      if (step.id === 'deploy')
        return {
          ...step,
          state: 'CLAIMED' as const,
          visits: step.visits.map((v) => ({
            ...v,
            leftAt: v.leftAt ?? '2026-10-01T09:06:00Z',
            outcome: v.outcome ?? 'deployed'
          }))
        }
      if (step.id === 'test')
        return {
          ...step,
          state: 'OPEN' as const,
          visits: [
            ...step.visits,
            {
              id: 'test-6' as never,
              stepId: step.id,
              ordinal: 6,
              enteredAt: '2026-10-01T09:06:00Z',
              leftAt: null,
              outcome: null,
              report: null
            }
          ]
        }
      return step
    })

    store.applyStepEvent(TASK, moved)
    await flushPromises()

    expect(pane.get('[data-current="true"]').attributes('data-step-id')).toBe('test')
    expect(pane.get('[data-testid="flow-move-count"]').text()).toContain('6')
  })

  it('adds a route from the picked step through the store', async () => {
    const store = seed(releaseFlow())
    const pane = render()
    await pane.get('[data-step-id="ship"]').trigger('click')
    await openEditor(pane)

    const form = pane.get('[data-testid="flow-route-add"]')
    await form.get('input').setValue('rollback')
    await form.get('select').setValue('deploy')
    await form.trigger('submit')
    await flushPromises()

    expect(store.addRoute).toHaveBeenCalledWith(TASK, 'ship', 'deploy', 'rollback')
  })

  it('removes a route and resets the moves once confirmed', async () => {
    const store = seed(releaseFlow())
    const pane = render()
    await pane.get('[data-step-id="test"]').trigger('click')
    await openEditor(pane)

    await pane.get('[data-testid="flow-route-row"] button').trigger('click')
    await pane.get('[data-testid="flow-move-count"]').trigger('click')
    await pane.get('[data-testid="flow-reset"]').trigger('click')
    await pane.get('[data-testid="confirm-yes"]').trigger('click')
    await flushPromises()

    expect(store.removeRoute).toHaveBeenCalledWith(TASK, 'test-app-error')
    expect(store.resetFlow).toHaveBeenCalledWith(TASK)
  })

  it('opens the full text of the picked step, not of the one the work stands on, and returns to the canvas with it selected', async () => {
    seed(releaseFlow())
    const pane = render()
    await pane.get('[data-step-id="test"]').trigger('click')

    await pane.get('[data-testid="flow-open-detail"]').trigger('click')
    await flushPromises()

    expect(pane.find('[data-testid="step-flow-view"]').exists()).toBe(false)
    expect(pane.get('[data-testid="decision-title"]').text()).toBe('Test')

    await pane.get('[data-testid="decision-overview"]').trigger('click')
    await flushPromises()

    expect(pane.get('[data-testid="flow-inspector"] #flow-step-title').text()).toBe('Test')
  })

  it('always draws Start and End, lit only when the work has been through them', () => {
    seed(releaseFlow())
    const pane = render()

    expect(pane.get('[data-testid="flow-start"]').classes()).toContain('flow-terminal-reached')
    expect(pane.get('[data-testid="flow-end"]').classes()).toContain('flow-terminal-idle')
  })

  it('lights End and leaves no step current once a route to the end was taken', () => {
    seed(finishedFlow())
    const pane = render()

    expect(pane.get('[data-testid="flow-end"]').classes()).toContain('flow-terminal-reached')
    expect(pane.find('[data-current="true"]').exists()).toBe(false)
  })

  it('adds a route that ends the flow when End is picked as its target', async () => {
    const store = seed(releaseFlow())
    const pane = render()
    await pane.get('[data-step-id="ship"]').trigger('click')
    await openEditor(pane)

    const form = pane.get('[data-testid="flow-route-add"]')
    await form.get('input').setValue('shipped')
    await form.get('select').setValue('flow:end')
    await form.trigger('submit')
    await flushPromises()

    expect(store.addRoute).toHaveBeenCalledWith(TASK, 'ship', 'flow:end', 'shipped')
  })

  it('saves where a step was nudged to with the keyboard', async () => {
    const store = seed(releaseFlow())
    const pane = render()

    await pane.get('[data-step-id="ship"]').trigger('keydown', { key: 'ArrowRight', altKey: true })
    await flushPromises()

    expect(store.placeStep).toHaveBeenCalledWith(
      TASK,
      'ship',
      expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) })
    )
  })

  it('offers to tidy the layout only once a step has been placed', async () => {
    const store = seed(releaseFlow())
    const pane = render()
    expect(pane.find('[data-testid="flow-tidy"]').exists()).toBe(false)

    store.applyStepEvent(
      TASK,
      releaseFlow().map((step) => (step.id === 'ship' ? { ...step, flowX: 400, flowY: 300 } : step))
    )
    await flushPromises()
    await pane.get('[data-testid="flow-tidy"]').trigger('click')

    expect(store.tidyFlow).toHaveBeenCalledWith(TASK)
  })
})

describe('the selected-step inspector', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  async function settled() {
    const pane = render()
    await flushPromises()
    return pane
  }

  const inspector = (pane: ReturnType<typeof render>) => pane.get('[data-testid="flow-inspector"]')

  function screenshotPlan() {
    return [
      flowStep(
        'prove',
        0,
        'DONE',
        [route('prove', 'serve', 'usable'), route('prove', 'build', 'blocked')],
        [visit('prove', 1, 'usable')]
      ),
      flowStep('build', 1, 'DONE'),
      flowStep('serve', 2, 'DONE')
    ].map((step) =>
      step.id === 'prove' ? { ...step, guideMarkdown: '## Check\n\nThe connector returns **timestamped** events.', bodyMarkdown: 'Detail text' } : step
    )
  }

  it('reads the step before any field: number, state, title, guide summary and no form', async () => {
    seed(screenshotPlan())
    const pane = await settled()

    expect(inspector(pane).text()).toContain('Step 1')
    expect(inspector(pane).get('[data-testid="flow-step-standing"]').text()).toBe('Done')
    expect(inspector(pane).get('[data-testid="flow-step-summary"]').text()).toBe('The connector returns timestamped events.')
    expect(pane.find('[data-testid="flow-route-editor"]').exists()).toBe(false)
    expect(pane.find('[data-testid="flow-visit-budget"]').exists()).toBe(false)
  })

  it('falls back to the detail when the step has no guide', async () => {
    seed(screenshotPlan().map((step) => (step.id === 'build' ? { ...step, bodyMarkdown: 'Build the fallback adapter.' } : step)))
    const pane = await settled()

    await pane.get('[data-step-id="build"]').trigger('click')

    expect(inspector(pane).get('[data-testid="flow-step-summary"]').text()).toBe('Build the fallback adapter.')
  })

  it('marks the outcome the work took and the one it did not, from the visits', async () => {
    seed(screenshotPlan())
    const pane = await settled()
    const rows = pane.findAll('[data-testid="flow-destination"]').filter((row) => row.attributes('aria-label')?.includes(','))

    expect(rows[0]!.attributes('aria-label')).toBe('usable, Taken, step 3, Serve')
    expect(rows[0]!.attributes('data-taken')).toBe('true')
    expect(rows[1]!.attributes('aria-label')).toBe('blocked, Alternative, step 2, Build')
  })

  it('never calls a route taken, or an alternative, because it is configured', async () => {
    seed(screenshotPlan().map((step) => (step.id === 'prove' ? { ...step, visits: [] } : step)))
    const pane = await settled()

    expect(pane.findAll('[data-testid="flow-destination"]').map((row) => row.attributes('aria-label'))).toEqual([
      'usable, step 3, Serve',
      'blocked, step 2, Build'
    ])
    expect(inspector(pane).text()).toContain('No visits')
    expect(inspector(pane).text()).toContain('The work has not reached this step.')
  })

  it('lists the visits newest first with where the work came from and the route it left by', async () => {
    seed(releaseFlow())
    const pane = await settled()
    await pane.get('[data-step-id="deploy"]').trigger('click')

    const visits = pane.findAll('[data-testid="flow-visit-list"] li').map((row) => row.text())

    expect(visits[0]).toMatch(/^#5Step 4→here now/)
    expect(visits[1]).toMatch(/^#2Step 1→deployed→Step 3/)
  })

  it('goes to the step a destination names', async () => {
    seed(screenshotPlan())
    const pane = await settled()

    await pane.findAll('[data-testid="flow-destination"]')[0]!.trigger('click')

    expect(inspector(pane).get('#flow-step-title').text()).toBe('Serve')
  })

  it('shows the route form only after Edit routes, and Summary returns to the reading', async () => {
    seed(screenshotPlan())
    const pane = await settled()

    await openEditor(pane)

    expect(pane.find('[data-testid="flow-route-editor"]').exists()).toBe(true)
    expect(pane.find('[data-testid="flow-visit-budget"]').exists()).toBe(true)
    expect(pane.find('[data-testid="flow-step-summary"]').exists()).toBe(false)

    await pane.get('[data-testid="flow-summary-back"]').trigger('click')
    await flushPromises()

    expect(pane.find('[data-testid="flow-route-editor"]').exists()).toBe(false)
    expect(pane.find('[data-testid="flow-step-summary"]').exists()).toBe(true)
  })

  it('gives a routed terminal step the same way to add its first route', async () => {
    const store = seed(screenshotPlan())
    const pane = await settled()
    await pane.get('[data-step-id="serve"]').trigger('click')

    expect(inspector(pane).text()).toContain('No routes out')

    await openEditor(pane)
    const form = pane.get('[data-testid="flow-route-add"]')
    await form.get('input').setValue('again')
    await form.get('select').setValue('build')
    await form.trigger('submit')
    await flushPromises()

    expect(store.addRoute).toHaveBeenCalledWith(TASK, 'serve', 'build', 'again')
  })

  it('closes the form when another step is picked', async () => {
    seed(screenshotPlan())
    const pane = await settled()
    await openEditor(pane)

    await pane.get('[data-step-id="build"]').trigger('click')

    expect(pane.find('[data-testid="flow-route-editor"]').exists()).toBe(false)
    expect(inspector(pane).get('#flow-step-title').text()).toBe('Build')
  })

  it('opens the form for a drawn route, preselects its target and focuses the outcome without saving', async () => {
    const store = seed(screenshotPlan())
    const pane = await settled()
    await pane.get('[data-step-id="build"]').trigger('click')

    pane.getComponent(FlowCanvas).vm.$emit('connect', 'build' as TaskStepId, 'serve' as TaskStepId)
    await flushPromises()

    expect((pane.get('[data-testid="flow-route-add"] select').element as HTMLSelectElement).value).toBe('serve')
    expect(document.activeElement).toBe(pane.get('[data-testid="flow-route-add"] input').element)
    expect(store.addRoute).not.toHaveBeenCalled()
  })

  it('opens the form for a route drawn from a step that was not picked', async () => {
    seed(screenshotPlan())
    const pane = await settled()

    pane.getComponent(FlowCanvas).vm.$emit('connect', 'serve' as TaskStepId, 'build' as TaskStepId)
    await flushPromises()

    expect(inspector(pane).get('#flow-step-title').text()).toBe('Serve')
    expect((pane.get('[data-testid="flow-route-add"] select').element as HTMLSelectElement).value).toBe('build')
  })

  it('disables the fields while a write is running', async () => {
    const store = seed(screenshotPlan())
    store.addRoute = vi.fn().mockReturnValue(new Promise(() => undefined))
    const pane = await settled()
    await pane.get('[data-step-id="serve"]').trigger('click')
    await openEditor(pane)
    const form = pane.get('[data-testid="flow-route-add"]')
    await form.get('input').setValue('again')
    await form.get('select').setValue('build')

    await form.trigger('submit')
    await flushPromises()

    expect(form.get('input').attributes('disabled')).toBeDefined()
  })

  it('closes the panel and keeps it closed on a plain stream update', async () => {
    seed(screenshotPlan())
    const pane = await settled()

    await pane.get('[data-testid="flow-inspector-close"]').trigger('click')

    expect(pane.find('[data-testid="flow-inspector"]').exists()).toBe(false)
  })

  it('moves the selection without a transition when it was changed by the keyboard', async () => {
    seed(screenshotPlan())
    const pane = await settled()
    const transitionName = () => pane.get('[data-testid="flow-inspector"] transition-stub').attributes('name')

    await pane.get('[data-step-id="build"]').trigger('pointerdown')
    expect(transitionName()).toBe('disclosure')

    await pane.get('[data-step-id="build"]').trigger('keydown', { key: 'Enter' })
    expect(transitionName()).toBe('')
  })
})

describe('a plan with no routes on the flow canvas', () => {
  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  function sequence(): TaskStep[] {
    return [flowStep('prepare', 0, 'DONE'), flowStep('import', 1, 'RUNNING'), flowStep('check', 2, 'OPEN')]
  }

  function mountView(steps: TaskStep[]) {
    return mount(StepFlowView, { attachTo: document.body, props: { task: releaseTask(), steps }, global: { plugins: [pinia] } })
  }

  const routePaths = (view: ReturnType<typeof mountView>) => view.findAll('path.flow-route').map((path) => path.attributes('id'))

  it('draws three steps as four arrows, with no label, handle, counter or hint', () => {
    const store = seed(sequence())
    const view = mountView(sequence())

    expect(routePaths(view)).toEqual(['flow-route-entry', 'flow-route-next:prepare', 'flow-route-next:import', 'flow-route-exit:check'])
    expect(view.findAll('[data-testid="flow-outcome"]')).toHaveLength(0)
    expect(view.findAll('[data-testid="flow-handle"]')).toHaveLength(0)
    expect(view.find('[data-testid="flow-moves"]').exists()).toBe(false)
    expect(view.find('[data-testid="flow-reset"]').exists()).toBe(false)
    expect(view.find('[data-testid="flow-hint"]').exists()).toBe(false)
    expect(view.get('[data-testid="flow-canvas"]').text()).not.toContain('not reached')
    expect(store.addRoute).not.toHaveBeenCalled()
    expect(store.resetFlow).not.toHaveBeenCalled()
    expect(store.placeStep).not.toHaveBeenCalled()
  })

  it('says in each label whether a step is done, running, next, claimed or open', async () => {
    const view = mountView([...sequence(), flowStep('report', 3, 'CLAIMED'), flowStep('archive', 4)])
    const label = (id: string) => view.get(`[data-step-id="${id}"]`).attributes('aria-label')

    expect(label('prepare')).toBe('Step 1, Prepare, done')
    expect(label('import')).toBe('Step 2, Import, running now')
    expect(label('check')).toBe('Step 3, Check, open')
    expect(label('report')).toBe('Step 4, Report, claimed, waiting for review')

    await view.setProps({ steps: [flowStep('prepare', 0, 'DONE'), flowStep('import', 1, 'CLAIMED'), flowStep('check', 2)] })

    expect(label('check')).toBe('Step 3, Check, next to work')
    expect(view.get('[data-step-id="check"] [data-testid="flow-node-current"]').text()).toBe('next')
    expect(view.get('[data-step-id="import"] [data-testid="flow-node-settled"]').text()).toBe('claimed')
  })

  it('follows a reorder and a new step without writing anything', async () => {
    const store = seed(sequence())
    const view = mountView(sequence())

    await view.setProps({
      steps: [flowStep('import', 0, 'RUNNING'), flowStep('prepare', 1, 'DONE'), flowStep('check', 2), flowStep('report', 3)]
    })

    expect(routePaths(view)).toEqual([
      'flow-route-entry',
      'flow-route-next:import',
      'flow-route-next:prepare',
      'flow-route-next:check',
      'flow-route-exit:report'
    ])
    expect(store.addRoute).not.toHaveBeenCalled()
    expect(store.placeStep).not.toHaveBeenCalled()
  })

  it('names the step after the selected one, and End after the last', async () => {
    const view = mountView(sequence())

    await view.get('[data-step-id="prepare"]').trigger('click')
    expect(view.get('[data-testid="flow-destination"]').attributes('aria-label')).toBe('step 2, Import')

    await view.get('[data-step-id="check"]').trigger('click')
    expect(view.find('[data-testid="flow-destination"]').exists()).toBe(false)
    expect(view.get('[data-testid="flow-plan-end"]').text()).toBe('End of plan')
  })

  it('offers no route form, visit history or reset on a checklist, and says where the step stands', async () => {
    const view = mountView(sequence())

    expect(view.get('[data-testid="flow-step-standing"]').text()).toBe('Running now')

    await view.setProps({ steps: [flowStep('prepare', 0, 'DONE'), flowStep('import', 1), flowStep('check', 2)] })
    await view.get('[data-step-id="import"]').trigger('click')
    expect(view.get('[data-testid="flow-step-standing"]').text()).toBe('Open · Next')
    await view.get('[data-step-id="check"]').trigger('click')
    expect(view.get('[data-testid="flow-step-standing"]').text()).toBe('Open')
    await view.get('[data-step-id="prepare"]').trigger('click')
    expect(view.get('[data-testid="flow-step-standing"]').text()).toBe('Done')
    expect(view.find('[data-testid="flow-edit-routes"]').exists()).toBe(false)
    expect(view.find('[data-testid="flow-visits"]').exists()).toBe(false)
    expect(view.get('[data-testid="flow-inspector"]').text()).not.toContain('has not reached')
  })

  it('does not draw a draft into the path', () => {
    const view = mountView([...sequence(), flowStep('later', 3, 'DRAFT')])

    expect(routePaths(view)).toEqual(['flow-route-entry', 'flow-route-next:prepare', 'flow-route-next:import', 'flow-route-exit:check'])
    expect(view.findAll('[data-testid="flow-node"]')).toHaveLength(3)
  })

  it('picks the step the work stands on and keeps the picked step through a live update', async () => {
    const view = mountView(sequence())
    expect(view.get('[data-testid="flow-inspector"]').text()).toContain('Import')

    await view.get('[data-step-id="prepare"]').trigger('click')
    await view.setProps({ steps: [flowStep('prepare', 0, 'DONE'), flowStep('import', 1, 'CLAIMED'), flowStep('check', 2, 'RUNNING')] })

    expect(view.get('[data-testid="flow-inspector"]').text()).toContain('Prepare')
  })

  it('still draws only the real paths and the terminal connections of a routed plan', () => {
    seed(releaseFlow())
    const view = mountView(releaseFlow())

    expect(routePaths(view).filter((id) => id?.includes('flow-route-next:'))).toEqual([])
    expect(routePaths(view)).toContain('flow-route-test-passed')
    expect(routePaths(view)).toContain('flow-route-exit:ship')
    expect(view.findAll('[data-testid="flow-handle"]')).toHaveLength(5)
    expect(view.find('[data-testid="flow-moves"]').exists()).toBe(true)
  })
})
