import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DeveloperProfileSection from '@/features/settings/components/DeveloperProfileSection.vue'
import { isDeveloperProfileConfigured, type DeveloperProfile } from '@/features/settings/model/developer-profile'
import { useDeveloperProfileStore } from '@/features/settings/store/developerProfile.store'

const fetchDeveloperProfile = vi.fn()
const saveDeveloperProfile = vi.fn()

vi.mock('@/features/settings/api/developerProfile.api', () => ({
  fetchDeveloperProfile: () => fetchDeveloperProfile(),
  saveDeveloperProfile: (...args: unknown[]) => saveDeveloperProfile(...args)
}))

const EMPTY: DeveloperProfile = { role: '', familiarWith: '', learning: '', preferences: '' }

function profile(overrides: Partial<DeveloperProfile> = {}): DeveloperProfile {
  return { ...EMPTY, ...overrides }
}

async function mountSection() {
  const wrapper = mount(DeveloperProfileSection)
  await flushPromises()
  return wrapper
}

function valueOf(wrapper: Awaited<ReturnType<typeof mountSection>>, testId: string): string {
  return (wrapper.get(`[data-testid="${testId}"]`).element as HTMLInputElement | HTMLTextAreaElement).value
}

describe('DeveloperProfileSection', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    fetchDeveloperProfile.mockReset()
    saveDeveloperProfile.mockReset()
  })

  it('fills the form with the saved profile', async () => {
    fetchDeveloperProfile.mockResolvedValue(profile({ role: 'Backend architect', learning: 'Vue 3 reactivity' }))

    const wrapper = await mountSection()

    expect(valueOf(wrapper, 'developer-profile-role')).toBe('Backend architect')
    expect(valueOf(wrapper, 'developer-profile-learning')).toBe('Vue 3 reactivity')
    expect(wrapper.find('[data-testid="developer-profile-fallback"]').exists()).toBe(false)
  })

  it('says how sessions write while no profile is saved', async () => {
    fetchDeveloperProfile.mockResolvedValue(EMPTY)

    const wrapper = await mountSection()

    expect(wrapper.get('[data-testid="developer-profile-fallback"]').text()).toContain('experienced engineer')
  })

  it('names its panel without repeating the title of the page', async () => {
    fetchDeveloperProfile.mockResolvedValue(EMPTY)

    const wrapper = await mountSection()

    expect(wrapper.find('section[aria-label="Developer profile"]').exists()).toBe(true)
    expect(wrapper.find('h2').exists()).toBe(false)
  })

  it('offers Save only once a field differs from the saved profile', async () => {
    fetchDeveloperProfile.mockResolvedValue(profile({ role: 'Backend architect' }))
    const wrapper = await mountSection()
    const save = wrapper.get('[data-testid="developer-profile-save"]')
    expect(save.attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="developer-profile-role"]').setValue('Backend architect  ')
    expect(save.attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="developer-profile-familiar-with"]').setValue('Java, SQL')
    expect(save.attributes('disabled')).toBeUndefined()
  })

  it('saves every field and keeps what the server stored in the store and the form', async () => {
    fetchDeveloperProfile.mockResolvedValue(EMPTY)
    const stored = profile({ role: 'Backend architect', familiarWith: 'Java, SQL', learning: 'CSS grid', preferences: 'Diagrams first' })
    saveDeveloperProfile.mockResolvedValue(stored)
    const wrapper = await mountSection()

    await wrapper.get('[data-testid="developer-profile-role"]').setValue('Backend architect ')
    await wrapper.get('[data-testid="developer-profile-familiar-with"]').setValue('Java, SQL')
    await wrapper.get('[data-testid="developer-profile-learning"]').setValue('CSS grid')
    await wrapper.get('[data-testid="developer-profile-preferences"]').setValue('Diagrams first')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(saveDeveloperProfile).toHaveBeenCalledWith({
      role: 'Backend architect ',
      familiarWith: 'Java, SQL',
      learning: 'CSS grid',
      preferences: 'Diagrams first'
    })
    expect(useDeveloperProfileStore().profile).toEqual(stored)
    expect(valueOf(wrapper, 'developer-profile-role')).toBe('Backend architect')
    expect(wrapper.get('[data-testid="developer-profile-save"]').attributes('disabled')).toBeDefined()
  })

  it('clears a field by saving it empty', async () => {
    fetchDeveloperProfile.mockResolvedValue(profile({ role: 'Backend architect' }))
    saveDeveloperProfile.mockResolvedValue(EMPTY)
    const wrapper = await mountSection()

    await wrapper.get('[data-testid="developer-profile-role"]').setValue('')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(saveDeveloperProfile).toHaveBeenCalledWith(EMPTY)
    expect(wrapper.find('[data-testid="developer-profile-fallback"]').exists()).toBe(true)
  })

  it('keeps the edits in the form when saving fails', async () => {
    fetchDeveloperProfile.mockResolvedValue(EMPTY)
    saveDeveloperProfile.mockRejectedValue(new Error('A developer role is capped at 200 characters'))
    const wrapper = await mountSection()

    await wrapper.get('[data-testid="developer-profile-role"]').setValue('Backend architect')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(valueOf(wrapper, 'developer-profile-role')).toBe('Backend architect')
    expect(wrapper.get('[data-testid="developer-profile-save"]').attributes('disabled')).toBeUndefined()
  })

  it('offers Retry when the profile cannot be read, and fills the form once it can', async () => {
    fetchDeveloperProfile.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(profile({ role: 'Backend architect' }))
    const wrapper = await mountSection()
    expect(wrapper.find('form').exists()).toBe(false)

    await wrapper.get('[data-testid="developer-profile-retry"]').trigger('click')
    await flushPromises()

    expect(valueOf(wrapper, 'developer-profile-role')).toBe('Backend architect')
  })
})

describe('isDeveloperProfileConfigured', () => {
  it('is true once any field holds more than blanks', () => {
    expect(isDeveloperProfileConfigured(null)).toBe(false)
    expect(isDeveloperProfileConfigured(profile({ role: '   ' }))).toBe(false)
    expect(isDeveloperProfileConfigured(profile({ preferences: 'Diagrams first' }))).toBe(true)
  })
})
