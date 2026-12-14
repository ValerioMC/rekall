import { z } from 'zod'
import { asDiagramId, asProjectId, asTaskId } from '@/model/branded'
import {
  DIAGRAM_KINDS,
  type DiagramExplanation,
  type DiagramScenario,
  type DiagramSheet,
  type Invariant,
  type LinkDriftKind,
  type SourceLocation,
  type Term,
  type Walkthrough,
  type WalkthroughChapter,
  type WalkthroughObject
} from '@/features/diagram/model/diagram'

const kind = z.enum(DIAGRAM_KINDS)

// The server omits empty optional fields to keep stored documents small; they are filled in
// here so every consumer reads one complete shape.
const SourceLocationSchema: z.ZodType<SourceLocation, z.ZodTypeDef, unknown> = z.object({
  file: z.string(),
  startLine: z.number().int().nullish().transform((value) => value ?? null),
  endLine: z.number().int().nullish().transform((value) => value ?? null),
  symbol: z.string().nullish().transform((value) => value ?? null)
})

const optionalText = z.string().nullish().transform((value) => value ?? null)

const WalkthroughSchema: z.ZodType<Walkthrough, z.ZodTypeDef, unknown> = z.object({
  external: z.array(z.string()).default([]),
  messages: z
    .record(
      z.object({
        explain: optionalText,
        input: optionalText,
        output: optionalText,
        opens: z.number().int().nullish().transform((value) => value ?? null),
        raisedAt: optionalText
      })
    )
    .default({}),
  loops: z.record(z.object({ passes: z.number().int(), note: z.string() })).default({})
})

const DiagramSheetSchema: z.ZodType<DiagramSheet, z.ZodTypeDef, unknown> = z.object({
  kind,
  title: optionalText,
  mermaid: z.string(),
  links: z.record(z.array(SourceLocationSchema)).default({}),
  walkthrough: WalkthroughSchema.nullish().transform((value) => value ?? null)
})

const DiagramScenarioSchema: z.ZodType<DiagramScenario, z.ZodTypeDef, unknown> = z.object({
  situation: z.string(),
  example: z.string(),
  outcome: z.string()
})

const steps = z.array(z.string()).default([])

const InvariantSchema: z.ZodType<Invariant, z.ZodTypeDef, unknown> = z.union([
  z.string().transform((text) => ({ text, steps: [] })),
  z.object({ text: z.string(), steps })
])

const ChapterSchema: z.ZodType<WalkthroughChapter, z.ZodTypeDef, unknown> = z.object({
  title: z.string(),
  summary: z.string(),
  sheet: z.number().int().default(0),
  fromMessage: z.number().int(),
  toMessage: z.number().int(),
  kind: z.enum(['story', 'failure']).default('story'),
  variants: z.array(z.object({ name: z.string(), fromMessage: z.number().int(), toMessage: z.number().int() })).default([]),
  differences: z.array(z.object({ topic: z.string(), text: z.string(), steps })).default([])
})

const TermSchema: z.ZodType<Term, z.ZodTypeDef, unknown> = z.object({
  term: z.string(),
  aliases: z.array(z.string()).default([]),
  definition: z.string()
})

const WalkthroughObjectSchema: z.ZodType<WalkthroughObject, z.ZodTypeDef, unknown> = z.object({
  name: z.string(),
  what: z.string(),
  example: optionalText,
  runtime: optionalText,
  createdAt: optionalText,
  usedAt: steps
})

const DiagramExplanationSchema: z.ZodType<DiagramExplanation, z.ZodTypeDef, unknown> = z.object({
  answer: z.string(),
  provenance: optionalText,
  invariants: z.array(InvariantSchema).default([]),
  chapters: z.array(ChapterSchema).default([]),
  terms: z.array(TermSchema).default([]),
  objects: z.array(WalkthroughObjectSchema).default([])
})

const summaryShape = {
  id: z.string().uuid().transform(asDiagramId),
  projectId: z.string().uuid().transform(asProjectId),
  taskId: z.string().uuid().transform(asTaskId).nullable(),
  title: z.string(),
  question: z.string(),
  kinds: z.array(kind),
  walkthrough: z.boolean().default(false),
  commitHash: optionalText,
  createdAt: z.string(),
  updatedAt: z.string()
}

export const DiagramSummarySchema = z.object(summaryShape)

export const DiagramSummaryListSchema = z.array(DiagramSummarySchema)

export const DiagramSchema = z.object({
  ...summaryShape,
  scenario: DiagramScenarioSchema.nullish().transform((value) => value ?? null),
  explanation: DiagramExplanationSchema.nullish().transform((value) => value ?? null),
  sheets: z.array(DiagramSheetSchema)
})

export const SourceExcerptSchema = z.object({
  file: z.string(),
  language: z.string().nullable(),
  highlightStart: z.number().int().nullable(),
  highlightEnd: z.number().int().nullable(),
  totalLines: z.number().int(),
  lines: z.array(z.object({ number: z.number().int(), text: z.string() })),
  truncated: z.boolean(),
  outOfRange: z.boolean().default(false)
})

const freshness = z.enum(['FRESH', 'DRIFTED', 'UNVERIFIED'])

const LinkDriftKindSchema: z.ZodType<LinkDriftKind, z.ZodTypeDef, unknown> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('FRESH') }),
  z.object({ type: z.literal('SHIFTED'), startLine: z.number().int(), endLine: z.number().int() }),
  z.object({ type: z.literal('MODIFIED') }),
  z.object({ type: z.literal('SYMBOL_MISSING') }),
  z.object({ type: z.literal('OUT_OF_RANGE'), totalLines: z.number().int() }),
  z.object({ type: z.literal('MISSING_FILE') })
])

export const DiagramDriftSchema = z.object({
  diagramId: z.string().uuid().transform(asDiagramId),
  status: freshness,
  commitHash: optionalText,
  currentHead: optionalText,
  canRelinkLines: z.boolean(),
  driftedLinks: z.array(
    z.object({
      sheet: z.number().int(),
      key: z.string(),
      sourceIndex: z.number().int(),
      file: z.string(),
      startLine: z.number().int().nullish().transform((value) => value ?? null),
      endLine: z.number().int().nullish().transform((value) => value ?? null),
      symbol: optionalText,
      kind: LinkDriftKindSchema
    })
  )
})

export const DiagramDriftSummaryListSchema = z.array(
  z.object({
    diagramId: z.string().uuid().transform(asDiagramId),
    status: freshness,
    driftedCount: z.number().int(),
    canRelinkLines: z.boolean()
  })
)

export const DiagramStreamEventSchema = z.object({
  diagramId: z.string().uuid().transform(asDiagramId),
  diagram: DiagramSummarySchema.nullable(),
  deleted: z.boolean()
})
