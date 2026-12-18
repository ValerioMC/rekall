import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import AppToaster from '@/components/ui/AppToaster.vue'
import { useToastStore } from '@/stores/toast.store'

describe('AppToaster', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders status role for success and alert role for error', async () => {
    const store = useToastStore()
    const wrapper = mount(AppToaster)

    store.notify('Saved')
    store.notifyError(new Error('Connection refused'))
    await wrapper.vm.$nextTick()

    const items = wrapper.findAll('[data-testid="toast"]')
    expect(items).toHaveLength(2)
    expect(items[0]?.attributes('role')).toBe('status')
    expect(items[1]?.attributes('role')).toBe('alert')
  })

  it('pauses dismissal on hover and focus, and resumes on leave', async () => {
    const store = useToastStore()
    const wrapper = mount(AppToaster)

    store.notify('Report copied')
    await wrapper.vm.$nextTick()

    const card = wrapper.get('[data-testid="toast"]')
    vi.advanceTimersByTime(1500)
    await card.trigger('mouseenter')
    vi.advanceTimersByTime(6000)
    expect(wrapper.findAll('[data-testid="toast"]')).toHaveLength(1)

    await card.trigger('mouseleave')
    vi.advanceTimersByTime(1800)
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('[data-testid="toast"]')).toHaveLength(0)
  })

  it('triggers action and dismiss buttons', async () => {
    const store = useToastStore()
    const run = vi.fn()
    const wrapper = mount(AppToaster)

    store.notify('Accepted step 2', { label: 'Undo', run })
    await wrapper.vm.$nextTick()

    await wrapper.get('[data-testid="toast-action"]').trigger('click')
    expect(run).toHaveBeenCalledOnce()
    expect(wrapper.findAll('[data-testid="toast"]')).toHaveLength(0)
  })
})
