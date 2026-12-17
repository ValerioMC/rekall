import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'
import { createDictationSession } from '@/features/voice/lib/dictation-session'

const startVoiceSessionMock = vi.fn()
const transcribeVoiceChunkMock = vi.fn()
const cancelVoiceSessionMock = vi.fn()

vi.mock('@/features/voice/api/voice.api', () => ({
  startVoiceSession: (...args: unknown[]) => startVoiceSessionMock(...args),
  transcribeVoiceChunk: (...args: unknown[]) => transcribeVoiceChunkMock(...args),
  cancelVoiceSession: (...args: unknown[]) => cancelVoiceSessionMock(...args)
}))

const TWENTY_FIVE_SECONDS = new ArrayBuffer(44 + 25_000 * 32)
const SELECTION = { provider: 'CODEX', model: null, effort: null, language: 'auto' } as const

describe('createDictationSession', () => {
  beforeEach(() => {
    let opened = 0
    startVoiceSessionMock.mockReset().mockImplementation(async () => ({ sessionId: `sess-${++opened}` }))
    transcribeVoiceChunkMock.mockReset().mockResolvedValue({ text: ' ciao ', detectedLanguage: 'it' })
    cancelVoiceSessionMock.mockReset().mockResolvedValue(undefined)
  })

  it('moves to a new session before the server limit, keeping the detected language', async () => {
    const session = createDictationSession(SELECTION, new AbortController().signal)
    await session.open()

    for (let chunk = 0; chunk < 3; chunk += 1) await session.transcribe(TWENTY_FIVE_SECONDS)

    expect(cancelVoiceSessionMock).toHaveBeenCalledWith('sess-1')
    expect(transcribeVoiceChunkMock.mock.calls.map(([id]) => id)).toEqual(['sess-1', 'sess-1', 'sess-2'])
    expect(startVoiceSessionMock.mock.calls[1]?.[0]).toMatchObject({ language: 'it' })
  })

  it('reopens a session the server has expired and sends the chunk again', async () => {
    transcribeVoiceChunkMock.mockRejectedValueOnce(new ApiError(404, 'gone', 'id'))
    const session = createDictationSession(SELECTION, new AbortController().signal)
    await session.open()

    await expect(session.transcribe(TWENTY_FIVE_SECONDS)).resolves.toBe('ciao')

    expect(transcribeVoiceChunkMock.mock.calls.map(([id]) => id)).toEqual(['sess-1', 'sess-2'])
  })
})
