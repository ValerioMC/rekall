import { ApiError } from '@/api/client'
import { cancelVoiceSession, startVoiceSession, transcribeVoiceChunk } from '@/features/voice/api/voice.api'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { VoiceLanguage, VoiceSelection } from '@/features/voice/model/voice'
import { VOICE_SAMPLE_RATE } from '@/features/voice/lib/wav-encoder'

/** The server refuses a session past this much audio, so a longer dictation moves to a new one. */
export const SESSION_AUDIO_LIMIT_MS = 60_000
const WAV_HEADER_BYTES = 44
const BYTES_PER_MS = (VOICE_SAMPLE_RATE * 2) / 1000

export interface DictationSession {
  open(): Promise<void>
  transcribe(wav: ArrayBuffer): Promise<string>
  close(): Promise<void>
}

export function createDictationSession(
  selection: VoiceSelection & { readonly provider: SessionProvider },
  signal: AbortSignal
): DictationSession {
  let sessionId: string | null = null
  let sentMs = 0
  let language: VoiceLanguage = selection.language

  async function open(): Promise<void> {
    const session = await startVoiceSession({ ...selection, language }, signal)
    sessionId = session.sessionId
    sentMs = 0
  }

  async function close(): Promise<void> {
    const closing = sessionId
    sessionId = null
    if (closing) await cancelVoiceSession(closing).catch(() => undefined)
  }

  async function reopen(): Promise<void> {
    await close()
    await open()
  }

  async function send(wav: ArrayBuffer): Promise<string> {
    const result = await transcribeVoiceChunk(sessionId!, wav, signal)
    if (language === 'auto' && result.detectedLanguage) language = result.detectedLanguage
    return result.text.trim()
  }

  async function transcribe(wav: ArrayBuffer): Promise<string> {
    const durationMs = (wav.byteLength - WAV_HEADER_BYTES) / BYTES_PER_MS
    if (!sessionId || sentMs + durationMs > SESSION_AUDIO_LIMIT_MS) await reopen()
    sentMs += durationMs
    try {
      return await send(wav)
    } catch (failure: unknown) {
      if (!(failure instanceof ApiError) || failure.status !== 404) throw failure
      await reopen()
      sentMs = durationMs
      return send(wav)
    }
  }

  return { open, transcribe, close }
}
