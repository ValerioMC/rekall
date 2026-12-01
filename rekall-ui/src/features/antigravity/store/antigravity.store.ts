import { ref } from 'vue'
import { defineStore } from 'pinia'
import {
  fetchAntigravityModels,
  fetchAntigravitySetup,
  installAntigravityIntegration
} from '@/features/antigravity/api/antigravity.api'
import type { AntigravityModel, AntigravitySetup } from '@/features/antigravity/model/antigravity'

export const useAntigravityStore = defineStore('antigravity', () => {
  const setup = ref<AntigravitySetup | null>(null)
  const models = ref<AntigravityModel[]>([])

  async function loadSetup(): Promise<void> {
    setup.value = await fetchAntigravitySetup()
  }

  async function loadModels(): Promise<void> {
    models.value = await fetchAntigravityModels()
  }

  async function install(): Promise<void> {
    setup.value = await installAntigravityIntegration()
  }

  return { setup, models, loadSetup, loadModels, install }
})
