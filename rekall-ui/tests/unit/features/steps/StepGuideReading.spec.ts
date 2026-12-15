import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import StepGuideReading from '@/features/steps/components/StepGuideReading.vue'

function read(markdown: string) {
  return mount(StepGuideReading, {
    props: { markdown, testId: 'step-guide-detail-read' },
    slots: { default: `<template #default="{ text, testId }"><p :data-testid="testId">{{ text }}</p></template>` }
  })
}

describe('reading a guide by its idea and checks', () => {
  it('puts the idea first, then the checks with their count, then the rest', () => {
    const view = read('**The idea.** One drag, one request.\n\n**Scenario.** You drag step 4.\n\n**What to check.**\n- Drag it.\n- Undo it.')

    const order = view.findAll('[data-testid^="guide-"]').map((part) => part.attributes('data-testid'))
    expect(order).toEqual(['guide-reading', 'guide-idea', 'guide-checks', 'guide-body'])
    expect(view.get('[data-testid="step-guide-detail-read-idea"]').text()).toBe('One drag, one request.')
    expect(view.get('[data-testid="step-guide-detail-read-body"]').text()).toBe('**Scenario.** You drag step 4.')
    expect(view.get('[data-testid="guide-checks"] h3').text()).toContain('What to check')
    expect(view.get('[data-testid="guide-checks"] h3').text()).toContain('2')
  })

  it('draws no empty part when the guide has only an idea', () => {
    const view = read('**The idea.** Just this.')

    expect(view.find('[data-testid="guide-idea"]').exists()).toBe(true)
    expect(view.find('[data-testid="guide-checks"]').exists()).toBe(false)
    expect(view.find('[data-testid="guide-body"]').exists()).toBe(false)
  })

  it('reads a guide without the lead-ins whole, under the test id it always had', () => {
    const old = '**Scenario.** In the Plan tab you drag a step.\n\n- one\n- two'
    const view = read(old)

    expect(view.find('[data-testid="guide-reading"]').exists()).toBe(false)
    expect(view.get('[data-testid="step-guide-detail-read"]').text()).toBe(old)
  })

  it('reads an empty guide as an empty whole', () => {
    const view = read('')

    expect(view.find('[data-testid="guide-reading"]').exists()).toBe(false)
    expect(view.get('[data-testid="step-guide-detail-read"]').text()).toBe('')
  })
})
