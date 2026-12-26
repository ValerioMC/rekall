import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DeveloperProfileBadge from '@/features/settings/components/DeveloperProfileBadge.vue'
import { useDeveloperProfileStore } from '@/features/settings/store/developerProfile.store'

const EMPTY = { role: '', familiarWith: '', learning: '', preferences: '' }

describe('DeveloperProfileBadge', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('claims nothing until the profile has been read', () => {
    expect(mount(DeveloperProfileBadge).text()).toBe('')
  })

  it('follows the profile as it is saved and cleared', async () => {
    const store = useDeveloperProfileStore()
    store.profile = EMPTY
    const badge = mount(DeveloperProfileBadge)
    expect(badge.text()).toBe('Not set')

    store.profile = { ...EMPTY, preferences: 'Diagrams first' }
    await badge.vm.$nextTick()
    expect(badge.text()).toBe('Read by sessions')

    store.profile = EMPTY
    await badge.vm.$nextTick()
    expect(badge.text()).toBe('Not set')
  })
})
