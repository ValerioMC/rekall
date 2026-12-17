import { ApiError } from '@/api/client'

export type DictationErrorKind = 'unsupported' | 'permission_denied' | 'prerequisite_missing' | 'provider'

export interface DictationFailure {
  readonly kind: DictationErrorKind
  readonly message: string
}

const PERMISSION_DENIED: DictationFailure = {
  kind: 'permission_denied',
  message: 'Allow Rekall in System Settings → Privacy & Security → Microphone, then press the mic again.'
}

export const CAPTURE_UNSUPPORTED: DictationFailure = {
  kind: 'unsupported',
  message: 'Microphone capture is not supported in this browser or WebView.'
}

export function classifyDictationFailure(failure: unknown): DictationFailure {
  if (failure instanceof DOMException) {
    if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(failure.name)) return PERMISSION_DENIED
    if (['NotFoundError', 'DevicesNotFoundError'].includes(failure.name)) {
      return { kind: 'unsupported', message: 'No microphone was found on this machine.' }
    }
  }
  if (failure instanceof ApiError) return classifyServerFailure(failure.message)
  if (failure instanceof Error) return { kind: 'provider', message: failure.message }
  return { kind: 'provider', message: 'Voice dictation could not start.' }
}

function classifyServerFailure(message: string): DictationFailure {
  const lower = message.toLowerCase()
  const missing = ['whisper', 'ggml-', 'prerequisite'].some((word) => lower.includes(word))
  return { kind: missing ? 'prerequisite_missing' : 'provider', message }
}
