import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import FormPanel from '@/components/ui/FormPanel.vue'

function bodyOf(props: { title?: string; flush?: boolean }) {
  const panel = mount(FormPanel, { props, slots: { default: '<p>body</p>' } })
  return { panel, isPadded: panel.get('p').element.parentElement!.classList.contains('p-5') }
}

describe('FormPanel', () => {
  it('lets rows reach its edges under a title', () => {
    const { panel, isPadded } = bodyOf({ title: 'Review' })

    expect(panel.get('h2').text()).toBe('Review')
    expect(isPadded).toBe(false)
  })

  it('pads a body that has no title', () => {
    const { panel, isPadded } = bodyOf({})

    expect(panel.find('header').exists()).toBe(false)
    expect(isPadded).toBe(true)
  })

  it('lets rows reach its edges without a title when asked', () => {
    expect(bodyOf({ flush: true }).isPadded).toBe(false)
  })
})
