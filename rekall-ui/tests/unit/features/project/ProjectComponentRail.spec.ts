import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import ProjectComponentRail from '@/features/project/components/ProjectComponentRail.vue'
import type { ProjectComponent } from '@/features/project/model/project-component'
import type { ProjectComponentId, ProjectId } from '@/model/branded'

const ROOT = '/work/shop'
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { template: '<div />' } }] })

function component(name: string, folder: string): ProjectComponent {
  return {
    id: name as ProjectComponentId,
    projectId: 'p-1' as ProjectId,
    name,
    folder,
    summary: `${name} summary`,
    description: '',
    position: 0,
    createdAt: '2026-10-05T10:00:00Z',
    updatedAt: '2026-10-05T10:00:00Z'
  }
}

const SERVICES = ['api', 'billing', 'ledger', 'notifier', 'refunds'].map((name) => component(name, `${ROOT}/services/${name}`))
const LIBS = ['money', 'ids', 'clock', 'retry'].map((name) => component(name, `${ROOT}/libs/${name}`))
const MANY = [...SERVICES, ...LIBS, component('bot', `${ROOT}/ops/bot`)]

function rail(components: readonly ProjectComponent[], selectedId: string | null = null) {
  return mount(ProjectComponentRail, {
    props: { components, selectedId: selectedId as ProjectComponentId | null, loading: false, projectFolder: ROOT },
    global: { plugins: [router] },
    attachTo: document.body
  })
}

const rowNames = (wrapper: ReturnType<typeof rail>) => wrapper.findAll('[data-testid="component-row-name"]').map((row) => row.text())

describe('the components rail', () => {
  it('opens only the group of the open component once there are many, and shows a component alone in its folder after the groups', () => {
    const wrapper = rail(MANY, 'money')

    expect(wrapper.get('[data-testid="component-group-toggle-services"]').attributes('aria-expanded')).toBe('false')
    expect(wrapper.get('[data-testid="component-group-toggle-libs"]').attributes('aria-expanded')).toBe('true')
    expect(rowNames(wrapper)).toEqual(['money', 'ids', 'clock', 'retry', 'bot'])
    expect(wrapper.get('[data-testid="components-lone"]').text()).toContain('ops')
  })

  it('folds and opens a group from its header, and every group from the header key', async () => {
    const wrapper = rail(MANY, 'money')

    await wrapper.get('[data-testid="component-group-toggle-services"]').trigger('click')
    expect(rowNames(wrapper)).toContain('api')

    await wrapper.get('[data-testid="components-fold-all"]').trigger('click')
    expect(rowNames(wrapper)).toEqual(['bot'])
    expect(wrapper.get('[data-testid="components-fold-all"]').text()).toBe('Open all')

    await wrapper.get('[data-testid="components-fold-all"]').trigger('click')
    expect(rowNames(wrapper)).toHaveLength(10)
  })

  it('opens the group of a component that becomes the open one', async () => {
    const wrapper = rail(MANY, 'money')
    await wrapper.get('[data-testid="components-fold-all"]').trigger('click')

    await wrapper.setProps({ selectedId: 'api' as ProjectComponentId })

    expect(wrapper.get('[data-testid="component-group-toggle-services"]').attributes('aria-expanded')).toBe('true')
  })

  it('opens every group with a match while filtering, counts what it shows and clears in one click', async () => {
    const wrapper = rail(MANY, 'money')

    expect(wrapper.find('[data-testid="components-filter-clear"]').exists()).toBe(false)
    await wrapper.get('[data-testid="components-filter"]').setValue('led')

    expect(rowNames(wrapper)).toEqual(['ledger'])
    expect(wrapper.get('[data-testid="components-count"]').text()).toBe('1 of 10')
    expect(wrapper.find('[data-testid="components-fold-all"]').exists()).toBe(false)

    await wrapper.get('[data-testid="components-filter-clear"]').trigger('click')
    expect(wrapper.get('[data-testid="components-count"]').text()).toBe('10')
    expect(wrapper.find('[data-testid="components-filter-clear"]').exists()).toBe(false)
  })

  it('lists components in a plain list when they all share one folder', () => {
    const wrapper = rail(SERVICES, 'api')

    expect(wrapper.find('[data-testid="component-group-toggle-services"]').exists()).toBe(false)
    expect(rowNames(wrapper)).toEqual(['api', 'billing', 'ledger', 'notifier', 'refunds'])
  })
})
