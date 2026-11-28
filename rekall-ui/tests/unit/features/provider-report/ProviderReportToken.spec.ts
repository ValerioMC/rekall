import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ProviderReportToken from '@/features/provider-report/components/ProviderReportToken.vue'

describe('a token figure in the provider report', () => {
  it.each([
    [8_378_680_000, '8.378,68M', '8.378.680.000 tokens'],
    [12_400, '12,4k', '12.400 tokens'],
    [950, '950', '950 tokens']
  ])('writes %i with European separators', (count, shown, exact) => {
    const figure = mount(ProviderReportToken, { props: { count } })

    expect(figure.text()).toBe(shown)
    expect(figure.attributes('title')).toBe(exact)
  })
})
