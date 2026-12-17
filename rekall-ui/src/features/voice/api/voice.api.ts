import { apiClient, request } from '@/api/client'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type {
  VoiceChunkResult,
  VoiceFinishResult,
  VoiceLanguage,
  VoiceOptions,
  VoiceSessionInfo
} from '@/features/voice/model/voice'
import {
  VoiceChunkSchema,
  VoiceFinishSchema,
  VoiceOptionsSchema,
  VoiceSessionSchema
} from './schemas/voice.schema'

export interface StartVoiceSessionPayload {
  readonly provider: SessionProvider
  readonly model?: string | null
  readonly effort?: string | null
  readonly language: VoiceLanguage
}

export async function fetchVoiceOptions(
  provider: SessionProvider,
  model?: string | null,
  signal?: AbortSignal
): Promise<VoiceOptions> {
  return request(async () =>
    VoiceOptionsSchema.parse(
      await apiClient('/api/voice/options', {
        method: 'GET',
        query: { provider, model: model || undefined },
        signal,
        retry: 0
      })
    )
  )
}

export async function startVoiceSession(
  payload: StartVoiceSessionPayload,
  signal?: AbortSignal
): Promise<VoiceSessionInfo> {
  return request(async () =>
    VoiceSessionSchema.parse(
      await apiClient('/api/voice/sessions', {
        method: 'POST',
        body: {
          provider: payload.provider,
          model: payload.model || undefined,
          effort: payload.effort || undefined,
          language: payload.language
        },
        signal,
        retry: 0
      })
    )
  )
}

export async function transcribeVoiceChunk(
  sessionId: string,
  wav: Blob | ArrayBuffer,
  signal?: AbortSignal
): Promise<VoiceChunkResult> {
  return request(async () =>
    VoiceChunkSchema.parse(
      await apiClient(`/api/voice/sessions/${encodeURIComponent(sessionId)}/chunks`, {
        method: 'POST',
        body: wav,
        headers: { 'Content-Type': 'audio/wav' },
        signal,
        retry: 0
      })
    )
  )
}

export async function finishVoiceSession(
  sessionId: string,
  finalWav?: Blob | ArrayBuffer | null,
  signal?: AbortSignal
): Promise<VoiceFinishResult> {
  return request(async () =>
    VoiceFinishSchema.parse(
      await apiClient(`/api/voice/sessions/${encodeURIComponent(sessionId)}/finish`, {
        method: 'POST',
        body: finalWav ?? undefined,
        headers: finalWav ? { 'Content-Type': 'audio/wav' } : undefined,
        signal,
        retry: 0
      })
    )
  )
}

export async function cancelVoiceSession(sessionId: string): Promise<void> {
  await request(async () => {
    await apiClient(`/api/voice/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
      retry: 0
    })
  })
}
