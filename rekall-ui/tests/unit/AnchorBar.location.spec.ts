import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import AnchorBar from '@/components/console/AnchorBar.vue'
import { mountWithHeaderChrome } from './support/mountWithHeaderChrome'

function render() {
  return mountWithHeaderChrome(AnchorBar, {
    global: { stubs: { HeaderStatus: true } }
  })
}

describe('the console header bar, at rest', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('leaves the center track open with no top-bar search button', () => {
    const wrapper = render()

    expect(wrapper.find('[data-testid="anchor-trigger"]').exists()).toBe(false)
    expect(wrapper.find('#app-header-extra').text()).toBe('')
    wrapper.unmount()
  })

  it('puts the live status in its own header slot, apart from the actions', () => {
    const wrapper = render()

    expect(wrapper.find('#app-header-status header-status-stub').exists()).toBe(true)
    expect(wrapper.find('#app-header-actions header-status-stub').exists()).toBe(false)
    expect(wrapper.find('#app-header-actions [data-testid="tags-trigger"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
