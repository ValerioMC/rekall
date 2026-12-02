import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { claimHeaderAnchor, useHeaderAnchor } from '@/composables/useHeaderAnchor'

function screen(anchor: () => string | undefined) {
  return defineComponent({
    setup() {
      claimHeaderAnchor(anchor)
      return () => h('div')
    }
  })
}

describe('the header anchor', () => {
  it('is whatever the screen in view says, and follows it', async () => {
    const shown = useHeaderAnchor()
    const anchor = ref<string | undefined>('project:vega')
    const wrapper = mount(screen(() => anchor.value))
    expect(shown.value).toBe('project:vega')

    anchor.value = 'project:orion'
    await nextTick()
    expect(shown.value).toBe('project:orion')
    wrapper.unmount()
    expect(shown.value).toBeUndefined()
  })

  it('is not blanked by a screen that leaves after the next one has claimed it', () => {
    const shown = useHeaderAnchor()
    const leaving = mount(screen(() => 'project:vega'))
    const arriving = mount(screen(() => 'company:acme'))

    leaving.unmount()
    expect(shown.value).toBe('company:acme')
    arriving.unmount()
  })
})
