import { excerptOf } from '@/features/principles/lib/principle-copy'
import type {
  PrincipleLanguage,
  PrincipleSet,
  PrincipleTopic
} from '@/features/principles/model/principles'
import type { PrincipleId, PrincipleSetId } from '@/model/branded'

export interface TextRun {
  readonly text: string
  readonly match: boolean
}

export interface PrincipleHit {
  readonly id: PrincipleId
  readonly setId: PrincipleSetId
  readonly language: string
  readonly framework: string | null
  readonly topic: string
  readonly title: readonly TextRun[]
  readonly snippet: readonly TextRun[]
}

function contains(text: string, needle: string): boolean {
  return text.toLowerCase().includes(needle.toLowerCase())
}

export function markRuns(text: string, needle: string): TextRun[] {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return text
    .split(new RegExp(`(${escaped})`, 'giu'))
    .filter((part) => part !== '')
    .map((part) => ({ text: part, match: part.toLowerCase() === needle.toLowerCase() }))
}

function snippetAround(body: string, needle: string): string {
  const line = body.split('\n').find((candidate) => contains(candidate, needle))
  return excerptOf(line ?? '') || excerptOf(body)
}

function hitsIn(
  set: PrincipleSet,
  place: Pick<PrincipleHit, 'language' | 'framework'>,
  topics: readonly PrincipleTopic[],
  needle: string
): PrincipleHit[] {
  return topics.flatMap((topic) =>
    set.principles
      .filter((principle) => principle.topicId === topic.id)
      .filter((principle) => contains(principle.title, needle) || contains(principle.bodyMarkdown, needle))
      .map((principle) => ({
        ...place,
        id: principle.id,
        setId: set.id,
        topic: topic.name,
        title: markRuns(principle.title, needle),
        snippet: markRuns(snippetAround(principle.bodyMarkdown, needle), needle)
      }))
  )
}

export function findPrinciples(
  languages: readonly PrincipleLanguage[],
  topics: readonly PrincipleTopic[],
  needle: string
): PrincipleHit[] {
  const wanted = needle.trim()
  if (wanted === '') return []
  return languages.flatMap(({ language, frameworks }) => [
    ...hitsIn(language, { language: language.name, framework: null }, topics, wanted),
    ...frameworks.flatMap((framework) =>
      hitsIn(framework, { language: language.name, framework: framework.name }, topics, wanted)
    )
  ])
}
