import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import PauseRuler from '@/features/voice/components/PauseRuler.vue'
import type { SendingPause } from '@/features/voice/model/speech'

function rulerAt(pause: SendingPause) {
  const ruler = mount(PauseRuler, {
    props: { modelValue: pause, 'onUpdate:modelValue': (picked: SendingPause) => void ruler.setProps({ modelValue: picked }) }
  })
  return ruler
}

async function pick(ruler: VueWrapper, pause: SendingPause): Promise<void> {
  await ruler.get(`input[value="${pause}"]`).setValue()
  await flushPromises()
}

function pauseChecked(ruler: VueWrapper): string[] {
  return ruler.findAll<HTMLInputElement>('input').filter(({ element }) => element.checked).map(({ element }) => element.value)
}

function goldLine(ruler: VueWrapper) {
  return ruler.find('[data-testid="pause-run"]')
}

describe('PauseRuler', () => {
  afterEach(() => {
    delete document.documentElement.dataset.motion
  })

  it('is one group of radio buttons in order, which is what the arrow keys move in', () => {
    const stops = rulerAt('2').findAll('input')

    expect(stops.map((stop) => stop.attributes('type'))).toEqual(Array(7).fill('radio'))
    expect(new Set(stops.map((stop) => stop.attributes('name'))).size).toBe(1)
    expect(stops[0]!.attributes('name')).toBeTruthy()
    expect(stops.map((stop) => stop.attributes('value'))).toEqual(['1', '1.5', '2', '2.5', '3', '4', '5'])
  })

  it('names every pause in words', () => {
    const names = rulerAt('2').findAll('input').map((stop) => stop.attributes('aria-label'))

    expect(names).toEqual(['1 second', '1.5 seconds', '2 seconds', '2.5 seconds', '3 seconds', '4 seconds', '5 seconds'])
  })

  it('opens on the saved pause and plays nothing', () => {
    const ruler = rulerAt('2.5')

    expect(pauseChecked(ruler)).toEqual(['2.5'])
    expect(ruler.get('.is-chosen').text()).toBe('2.5 s')
    expect(goldLine(ruler).exists()).toBe(false)
  })

  it('gives the pause that is picked, moves the key to it and plays it once', async () => {
    const ruler = rulerAt('2')

    await pick(ruler, '4')

    expect(ruler.emitted('update:modelValue')).toEqual([['4']])
    expect(ruler.get('.is-chosen').text()).toBe('4 s')
    expect(ruler.get('fieldset').attributes('style')).toContain('--chosen: 4')
    expect(goldLine(ruler).exists()).toBe(true)

    await ruler.get('.is-chosen .pause-key').trigger('animationend')
    expect(goldLine(ruler).exists()).toBe(false)
  })

  it('starts over when another pause is picked while one plays', async () => {
    const ruler = rulerAt('2')
    await pick(ruler, '4')
    const first = goldLine(ruler).element

    await pick(ruler, '3')

    expect(goldLine(ruler).element).not.toBe(first)
  })

  it('moves the key and plays nothing with reduced motion', async () => {
    document.documentElement.dataset.motion = 'reduced'
    const ruler = rulerAt('2')

    await pick(ruler, '5')

    expect(ruler.get('.is-chosen').text()).toBe('5 s')
    expect(goldLine(ruler).exists()).toBe(false)
  })

  it('stops playing when it is switched off', async () => {
    const ruler = rulerAt('2')
    await pick(ruler, '5')

    await ruler.setProps({ disabled: true })
    expect(ruler.get('fieldset').attributes('disabled')).toBeDefined()
    expect(goldLine(ruler).exists()).toBe(false)

    await ruler.setProps({ disabled: false })
    expect(goldLine(ruler).exists()).toBe(false)
  })

  it('goes back to the saved pause when the one picked was not kept', async () => {
    const ruler = mount(PauseRuler, { props: { modelValue: '2', 'onUpdate:modelValue': () => undefined } })

    await pick(ruler, '4')

    expect(pauseChecked(ruler)).toEqual(['2'])
    expect(goldLine(ruler).exists()).toBe(false)
  })
})
