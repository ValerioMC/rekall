import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import DiagramViewport from '@/features/diagram/components/canvas/DiagramViewport.vue'
import { provideDiagramCamera } from '@/features/diagram/composables/useDiagramCamera'

const mounted: VueWrapper[] = []
const initialTransform = 'translate(30 40) scale(1.25)'

function viewport() {
  const wrapper = mount(
    defineComponent({
      setup() {
        const camera = provideDiagramCamera()
        camera.set({ x: 30, y: 40, k: 1.25 })
        return () => h(DiagramViewport, { worldKey: 'sheet' }, () => h('rect', { 'data-element': 'node' }))
      }
    })
  )
  mounted.push(wrapper)
  return wrapper.getComponent(DiagramViewport)
}

function pointer(clientX: number, clientY: number, pointerId = 1): PointerEventInit {
  return { clientX, clientY, pointerId, button: 0 }
}

afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()))

describe('DiagramViewport', () => {
  it('pans the world and its dotted grid together by the pointer distance at the current zoom', async () => {
    const wrapper = viewport()
    const canvas = wrapper.get('[data-testid="diagram-canvas"]')
    const world = canvas.get('svg > g')

    await canvas.trigger('pointerdown', pointer(80, 60))
    await canvas.trigger('pointermove', pointer(92, 55))
    expect(canvas.classes()).toContain('cursor-grabbing')
    expect(world.attributes('transform')).toBe('translate(42 35) scale(1.25)')
    expect(canvas.get('pattern').attributes('patternTransform')).toBe(world.attributes('transform'))

    await canvas.trigger('pointermove', pointer(65, 88))
    await canvas.trigger('pointerup', pointer(65, 88))
    await canvas.trigger('pointermove', pointer(20, 20))
    expect(world.attributes('transform')).toBe('translate(15 68) scale(1.25)')
    expect(canvas.classes()).toContain('cursor-grab')
    expect(wrapper.emitted('clear')).toBeUndefined()
  })

  it('keeps the diagram still for a background click with slight pointer movement', async () => {
    const wrapper = viewport()
    const canvas = wrapper.get('[data-testid="diagram-canvas"]')

    await canvas.trigger('pointerdown', pointer(80, 60))
    await canvas.trigger('pointermove', pointer(81, 60))
    await canvas.trigger('pointermove', pointer(80, 61))
    await canvas.trigger('pointerup', pointer(81, 61))

    expect(canvas.get('svg > g').attributes('transform')).toBe(initialTransform)
    expect(wrapper.emitted('clear')).toEqual([[]])
  })

  it('keeps a press on a diagram element available for element interaction', async () => {
    const wrapper = viewport()
    const canvas = wrapper.get('[data-testid="diagram-canvas"]')

    await canvas.get('[data-element="node"]').trigger('pointerdown', pointer(80, 60))
    await canvas.trigger('pointermove', pointer(40, 60))
    await canvas.trigger('pointerup', pointer(40, 60))

    expect(canvas.get('svg > g').attributes('transform')).toBe(initialTransform)
    expect(wrapper.emitted('clear')).toBeUndefined()
  })

  it.each(['pointercancel', 'lostpointercapture'])(
    'ends the gesture on %s without clearing the selection',
    async (event) => {
      const wrapper = viewport()
      const canvas = wrapper.get('[data-testid="diagram-canvas"]')

      await canvas.trigger('pointerdown', pointer(80, 60))
      await canvas.trigger(event, pointer(80, 60))
      await canvas.trigger('pointermove', pointer(96, 60))
      await canvas.trigger('pointerup', pointer(96, 60))

      expect(canvas.classes()).toContain('cursor-grab')
      expect(canvas.get('svg > g').attributes('transform')).toBe(initialTransform)
      expect(wrapper.emitted('clear')).toBeUndefined()
    }
  )

  it('keeps the original pointer in control when a second pointer presses the canvas', async () => {
    const wrapper = viewport()
    const canvas = wrapper.get('[data-testid="diagram-canvas"]')

    await canvas.trigger('pointerdown', pointer(80, 60))
    await canvas.trigger('pointerdown', pointer(160, 60, 2))
    await canvas.trigger('pointermove', pointer(150, 60, 2))
    await canvas.trigger('pointerup', pointer(150, 60, 2))
    await canvas.trigger('pointermove', pointer(90, 60))
    await canvas.trigger('pointerup', pointer(90, 60))

    expect(canvas.get('svg > g').attributes('transform')).toBe('translate(40 40) scale(1.25)')
    expect(wrapper.emitted('clear')).toBeUndefined()
  })
})
