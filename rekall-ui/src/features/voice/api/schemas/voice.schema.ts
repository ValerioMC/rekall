import { z } from 'zod'
import { SESSION_PROVIDERS } from '@/features/claude/model/session-provider'
import { VOICE_LANGUAGES } from '@/features/voice/model/voice'

export const SessionProviderSchema = z.enum(SESSION_PROVIDERS)

export const VoiceLanguageSchema = z.enum(VOICE_LANGUAGES)

export const VoiceModeSchema = z.enum(['direct_audio', 'local_asr_with_refinement'])

export const VoiceUnavailableReasonSchema = z.enum(['account_unavailable', 'local_prerequisite_missing'])

export const VoiceModelOptionSchema = z.object({
  id: z.string(),
  displayName: z.string()
})

export const VoiceEffortOptionSchema = z.object({
  id: z.string(),
  label: z.string()
})

export const VoiceLanguageOptionSchema = z.object({
  code: VoiceLanguageSchema,
  label: z.string()
})

export const LocalAsrStatusSchema = z.object({
  binaryFound: z.boolean(),
  modelName: z.string().nullable(),
  expectedModelDir: z.string(),
  installHint: z.string()
})

export const VoiceOptionsSchema = z.object({
  provider: SessionProviderSchema,
  mode: VoiceModeSchema,
  available: z.boolean(),
  unavailableReason: VoiceUnavailableReasonSchema.nullable(),
  unavailableMessage: z.string().nullable(),
  models: z.array(VoiceModelOptionSchema),
  selectedModel: z.string().nullable(),
  efforts: z.array(VoiceEffortOptionSchema),
  defaultEffort: z.string().nullable(),
  languages: z.array(VoiceLanguageOptionSchema),
  localAsr: LocalAsrStatusSchema.nullable()
})

export const VoiceSessionSchema = z.object({
  sessionId: z.string(),
  provider: SessionProviderSchema,
  mode: VoiceModeSchema,
  language: VoiceLanguageSchema
})

export const VoiceChunkSchema = z.object({
  text: z.string(),
  detectedLanguage: VoiceLanguageSchema.nullable(),
  sequence: z.number().int().nonnegative()
})

export const VoiceFinishSchema = z.object({
  text: z.string(),
  detectedLanguage: VoiceLanguageSchema.nullable(),
  formattingApplied: z.boolean().optional()
})
