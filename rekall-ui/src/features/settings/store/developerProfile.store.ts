import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { fetchDeveloperProfile, saveDeveloperProfile } from '@/features/settings/api/developerProfile.api'
import type { DeveloperProfile } from '@/features/settings/model/developer-profile'

/** The developer profile as the server stores it; null until it has been read. */
export const useDeveloperProfileStore = defineStore('developerProfile', () => {
  const profile = ref<DeveloperProfile | null>(null)
  const loaded = computed<boolean>(() => profile.value !== null)

  async function load(): Promise<void> {
    profile.value = await fetchDeveloperProfile()
  }

  async function ensureLoaded(): Promise<void> {
    if (loaded.value) return
    await load()
  }

  async function save(change: DeveloperProfile): Promise<void> {
    profile.value = await saveDeveloperProfile(change)
  }

  return { profile, loaded, load, ensureLoaded, save }
})
