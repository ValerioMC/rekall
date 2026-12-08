import { apiClient, request } from '@/api/client'
import { DeveloperProfileSchema } from './schemas/developerProfile.schema'
import type { DeveloperProfile } from '@/features/settings/model/developer-profile'

export async function fetchDeveloperProfile(): Promise<DeveloperProfile> {
  return request(async () => DeveloperProfileSchema.parse(await apiClient('/api/developer-profile')))
}

export async function saveDeveloperProfile(change: DeveloperProfile): Promise<DeveloperProfile> {
  return request(async () =>
    DeveloperProfileSchema.parse(await apiClient('/api/developer-profile', { method: 'PUT', body: change }))
  )
}
