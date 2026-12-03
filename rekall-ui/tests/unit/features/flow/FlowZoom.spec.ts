import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import FlowCanvas from '@/features/flow/components/FlowCanvas.vue'
import { readFlow } from '@/features/flow/lib/step-flow'
import { releaseFlow } from './flow.fixtures'

function canvas() {
  return mount(FlowCanvas, { props: { flow: readFlow(releaseFlow()), selectedId: null } })
}

function pointer(clientX: number, clientY: number, pointerId = 1): PointerEventInit {
  return { clientX, clientY, pointerId, button: 0 }
}

describe('the flow canvas camera', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  })

  afterEach(() => {
    delete document.documentElement.dataset.motion
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('opens fitted, zooms in and out by steps, and fits again on demand', async () => {
    const pane = canvas()
    const level = () => pane.get('[data-testid="flow-zoom-level"]').text()
    expect(level()).toBe('100%')

    await pane.get('[data-testid="flow-zoom-in"]').trigger('click')
    expect(level()).toBe('120%')

    await pane.get('[data-testid="flow-zoom-out"]').trigger('click')
    await pane.get('[data-testid="flow-zoom-out"]').trigger('click')
    expect(level()).toBe('83%')

    await pane.get('[data-testid="flow-fit"]').trigger('click')
    await vi.advanceTimersByTimeAsync(300)
    expect(level()).toBe('100%')
  })

  it('scales the drawing and dotted grid together', async () => {
    const pane = canvas()
    await pane.get('[data-testid="flow-zoom-out"]').trigger('click')

    const viewport = pane.get<HTMLElement>('[data-testid="flow-canvas"]')
    const surface = viewport.get('div[style*="transform:"]')
    expect(surface.attributes('style')).toContain('scale(0.8333')
    expect(parseFloat(viewport.element.style.backgroundSize)).toBeCloseTo(26 / 1.2)
  })

  it('pans a fitted graph and its dots in either direction and resets the camera with Fit', async () => {
    const pane = canvas()
    const viewport = pane.get<HTMLElement>('[data-testid="flow-canvas"]')
    const surface = viewport.get<HTMLElement>('div[style*="transform:"]')
    const fitted = surface.element.style.transform
    const gridOrigin = viewport.element.style.backgroundPosition

    await viewport.trigger('pointerdown', pointer(80, 60))
    await viewport.trigger('pointermove', pointer(112, 38))
    expect(surface.element.style.transform).toBe('translate(32px, -22px) scale(1)')
    expect(viewport.element.style.backgroundPosition).toBe('32px -22px')

    await viewport.trigger('pointerup', pointer(56, 76))
    expect(surface.element.style.transform).toBe('translate(-24px, 16px) scale(1)')
    expect(viewport.element.style.backgroundPosition).toBe('-24px 16px')
    expect(pane.emitted('select')).toBeUndefined()
    expect(pane.emitted('place')).toBeUndefined()

    await pane.get('[data-testid="flow-fit"]').trigger('click')
    await vi.advanceTimersByTimeAsync(300)
    expect(surface.element.style.transform).toBe(fitted)
    expect(viewport.element.style.backgroundPosition).toBe(gridOrigin)
  })

  it('lets a background press take over Fit before crossing the pan threshold', async () => {
    const pane = canvas()
    const viewport = pane.get<HTMLElement>('[data-testid="flow-canvas"]')
    const surface = viewport.get<HTMLElement>('div[style*="transform:"]')
    await viewport.trigger('pointerdown', pointer(80, 60))
    await viewport.trigger('pointerup', pointer(180, 60))

    await pane.get('[data-testid="flow-fit"]').trigger('click')
    await vi.advanceTimersByTimeAsync(64)
    const intermediate = parseFloat(surface.element.style.transform.slice('translate('.length))
    expect(intermediate).toBeGreaterThan(0)
    expect(intermediate).toBeLessThan(100)
    expect(parseFloat(viewport.element.style.backgroundPosition)).toBeCloseTo(intermediate)

    await viewport.trigger('pointerdown', pointer(80, 60))
    await vi.advanceTimersByTimeAsync(300)
    expect(parseFloat(surface.element.style.transform.slice('translate('.length))).toBeCloseTo(intermediate)

    await viewport.trigger('pointerup', pointer(100, 60))
    expect(parseFloat(surface.element.style.transform.slice('translate('.length))).toBeCloseTo(intermediate + 20)
  })

  it.each(['console', 'system'])('fits immediately with %s motion reduction', async (preference) => {
    if (preference === 'console') document.documentElement.dataset.motion = 'reduced'
    else vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({ matches: query === '(prefers-reduced-motion: reduce)' }) as MediaQueryList)
    const pane = canvas()
    const level = () => pane.get('[data-testid="flow-zoom-level"]').text()

    await pane.get('[data-testid="flow-zoom-in"]').trigger('click')
    expect(level()).toBe('120%')
    await pane.get('[data-testid="flow-fit"]').trigger('click')

    expect(level()).toBe('100%')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('clears selection on a background click without moving the graph', async () => {
    const pane = canvas()
    const viewport = pane.get('[data-testid="flow-canvas"]')
    const surface = viewport.get('div[style*="transform:"]')
    const fitted = surface.attributes('style')

    await surface.trigger('pointerdown', pointer(80, 60))
    await viewport.trigger('pointerup', pointer(81, 61))

    expect(surface.attributes('style')).toBe(fitted)
    expect(pane.emitted('select')).toEqual([[null]])
  })

  it('keeps step dragging separate from background panning when zoomed and panned', async () => {
    const pane = canvas()
    const viewport = pane.get('[data-testid="flow-canvas"]')
    const surface = viewport.get('div[style*="transform:"]')
    const node = viewport.get('[data-testid="flow-node"]')
    const nodeBox = node.element.parentElement!.style
    const start = { x: parseFloat(nodeBox.left), y: parseFloat(nodeBox.top) }

    await pane.get('[data-testid="flow-zoom-in"]').trigger('click')
    await viewport.trigger('pointerdown', pointer(80, 60))
    await viewport.trigger('pointerup', pointer(112, 38))
    const panned = surface.attributes('style')

    await node.trigger('pointerdown', pointer(80, 60))
    window.dispatchEvent(new PointerEvent('pointermove', pointer(104, 96)))
    window.dispatchEvent(new PointerEvent('pointerup', pointer(104, 96)))

    expect(surface.attributes('style')).toBe(panned)
    expect(pane.emitted('place')).toEqual([
      [node.attributes('data-step-id'), { x: Math.round(start.x + 20), y: Math.round(start.y + 30) }]
    ])
  })
})
