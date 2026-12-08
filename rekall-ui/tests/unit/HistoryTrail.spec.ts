import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { computed, ref } from 'vue'
import type { Place } from '@/common/shell/history-place'
import type { PositionedPlace, TrailSides } from '@/common/shell/history-trail-view'
import HistoryArrows from '@/components/shell/HistoryArrows.vue'

const goTo = vi.fn<(position: number) => void>()
const sides = ref<TrailSides>({ back: [], here: null, forward: [] })

vi.mock('@/composables/useNavigationHistory', () => ({
  useNavigationHistory: () => ({
    canGoBack: computed(() => sides.value.back.length > 0),
    canGoForward: computed(() => sides.value.forward.length > 0),
    entries: computed(() => sides.value),
    goBack: vi.fn(),
    goForward: vi.fn(),
    goTo
  })
}))

const RV = 'VFORGE / Rekall vR'

function at(position: number, title: string, kind: Place['kind'], gone = false): PositionedPlace {
  return { position, place: { title, context: kind === 'screen' ? null : RV, kind, gone } }
}

/** The journey the mockup shows: RV-253's Plan, a knowledge page, Settings' help, RV-250's description, then Back once from its Plan. */
const JOURNEY: TrailSides = {
  back: [at(3, 'Settings · Help', 'screen'), at(2, 'Rekall vR · Knowledge · Panning diagram canvases', 'knowledge'), at(1, 'RV-253 · Plan', 'plan')],
  here: at(4, 'RV-250 · Description', 'task'),
  forward: [at(5, 'RV-250 · Plan', 'plan')]
}

let wrapper: VueWrapper | null = null

async function openTrail(trail: TrailSides): Promise<VueWrapper> {
  sides.value = trail
  wrapper = mount(HistoryArrows, { attachTo: document.body })
  await wrapper.get('[data-testid="history-trail-key"]').trigger('click')
  await flushPromises()
  return wrapper
}

function rows(page: VueWrapper) {
  return page.findAll('[data-testid="history-trail-row"]')
}

function focusedLabel(): string | null {
  return document.activeElement?.getAttribute('aria-label') ?? null
}

beforeEach(() => {
  goTo.mockReset()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

describe('the history trail', () => {
  it('lists the places back oldest first, then the current one, then the places ahead', async () => {
    const page = await openTrail(JOURNEY)

    expect(rows(page).map((row) => row.attributes('aria-label'))).toEqual([
      'Back to RV-253 · Plan, 3 places back',
      'Back to Rekall vR · Knowledge · Panning diagram canvases, 2 places back',
      'Back to Settings · Help, 1 place back',
      'RV-250 · Description, current place',
      'Forward to RV-250 · Plan, 1 place ahead'
    ])
    expect(page.get('[data-testid="history-trail-count"]').text()).toBe('3 back · 1 ahead')
  })

  it('announces how far the trail reaches on its key', async () => {
    const page = await openTrail(JOURNEY)

    expect(page.get('[data-testid="history-trail-key"]').attributes('aria-label')).toBe('History, 3 places back, 1 ahead')
  })

  it('opens on the place one back, so Enter at once equals Back', async () => {
    await openTrail(JOURNEY)

    expect(focusedLabel()).toBe('Back to Settings · Help, 1 place back')
  })

  it('jumps to a picked place in one move and closes', async () => {
    const page = await openTrail(JOURNEY)

    await rows(page)[0]!.trigger('click')

    expect(goTo).toHaveBeenCalledWith(1)
    expect(page.find('[data-testid="history-trail"]').exists()).toBe(false)
  })

  it('moves further back with the up arrow and forward with the down arrow, past the current place', async () => {
    const page = await openTrail(JOURNEY)
    const trail = page.get('[data-testid="history-trail"]')

    await trail.trigger('keydown', { key: 'ArrowUp' })
    expect(focusedLabel()).toBe('Back to Rekall vR · Knowledge · Panning diagram canvases, 2 places back')

    await trail.trigger('keydown', { key: 'ArrowDown' })
    await trail.trigger('keydown', { key: 'ArrowDown' })
    expect(focusedLabel()).toBe('Forward to RV-250 · Plan, 1 place ahead')
  })

  it('closes on Escape and gives the focus back to its key', async () => {
    const page = await openTrail(JOURNEY)

    await page.get('[data-testid="history-trail"]').trigger('keydown', { key: 'Escape' })

    expect(page.find('[data-testid="history-trail"]').exists()).toBe(false)
    expect(document.activeElement).toBe(page.get('[data-testid="history-trail-key"]').element)
  })

  it('keeps a deleted place on the trail, tagged, and refuses to jump to it', async () => {
    const page = await openTrail({ ...JOURNEY, back: [...JOURNEY.back, at(0, 'RV-247 · Wrapup', 'task', true)] })
    const deleted = rows(page)[0]!

    expect(deleted.attributes('aria-label')).toBe('RV-247 · Wrapup, deleted, 4 places back, unavailable')
    expect(deleted.attributes('aria-disabled')).toBe('true')
    expect(deleted.text()).toContain('deleted since you were there')

    await deleted.trigger('click')
    expect(goTo).not.toHaveBeenCalled()

    const trail = page.get('[data-testid="history-trail"]')
    await trail.trigger('keydown', { key: 'ArrowUp' })
    await trail.trigger('keydown', { key: 'ArrowUp' })
    await trail.trigger('keydown', { key: 'ArrowUp' })
    expect(focusedLabel()).toBe('Back to RV-253 · Plan, 3 places back')
  })

  it('marks each place with its kind and sets apart the word that names it', async () => {
    const page = await openTrail(JOURNEY)

    expect(rows(page).map((row) => row.attributes('data-kind'))).toEqual(['plan', 'knowledge', 'screen', 'task', 'plan'])
    expect(rows(page).map((row) => row.get('[data-testid="history-trail-word"]').text())).toEqual([
      'Plan',
      'Knowledge',
      'Help',
      'Description',
      'Plan'
    ])
    expect(rows(page)[1]!.get('.trail-title').text()).toBe('Rekall vR · Knowledge · Panning diagram canvases')
  })

  it('keeps the glyph of what a deleted place was', async () => {
    const page = await openTrail({ ...JOURNEY, back: [...JOURNEY.back, at(0, 'RV-247 · Deviation of step 2', 'deviation', true)] })

    expect(rows(page)[0]!.get('svg').attributes('data-kind')).toBe('deviation')
  })

  it('cuts the far end of a long history into one line', async () => {
    const back = Array.from({ length: 12 }, (_, index) => at(11 - index, `Place ${11 - index}`, 'screen'))
    const page = await openTrail({ back, here: at(12, 'Review', 'screen'), forward: [] })

    expect(rows(page)).toHaveLength(9)
    expect(page.get('[data-testid="history-trail-older"]').text()).toBe('+ 4 older places · Back reaches them')
  })

  it('opens from the keyboard chord anywhere on the page', async () => {
    sides.value = JOURNEY
    wrapper = mount(HistoryArrows, { attachTo: document.body })

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown', altKey: true }))
    await flushPromises()

    expect(wrapper.find('[data-testid="history-trail"]').exists()).toBe(true)
  })
})
