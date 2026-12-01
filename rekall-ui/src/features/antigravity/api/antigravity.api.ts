import { apiClient, request } from '@/api/client'
import {
  AntigravityModelsSchema,
  AntigravitySetupSchema,
  AntigravityUsageSchema
} from '@/features/antigravity/api/antigravity.schema'
import type { AntigravityModel, AntigravitySetup, AntigravityUsage } from '@/features/antigravity/model/antigravity'

export function fetchAntigravityModels(): Promise<AntigravityModel[]> {
  return request(async () => AntigravityModelsSchema.parse(await apiClient('/api/antigravity/models')))
}

export function fetchAntigravitySetup(): Promise<AntigravitySetup> {
  return request(async () => AntigravitySetupSchema.parse(await apiClient('/api/settings/antigravity')))
}

export function installAntigravityIntegration(): Promise<AntigravitySetup> {
  return request(async () =>
    AntigravitySetupSchema.parse(await apiClient('/api/settings/antigravity/install', { method: 'POST' }))
  )
}

export function fetchAntigravityUsage(refresh = false): Promise<AntigravityUsage> {
  return request(async () =>
    AntigravityUsageSchema.parse(
      await apiClient('/api/antigravity/usage', { query: refresh ? { refresh: true } : {} })
    )
  )
}
