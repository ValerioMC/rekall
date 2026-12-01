import { proseOf, renamesOf } from '@/features/knowledge/lib/comparison'
import { SUBJECT_WORD } from '@/features/knowledge/lib/change-words'
import type { CoordinateSnapshot, KnowledgeChange, KnowledgeSnapshot } from '@/features/knowledge/model/change'
import type { Entry } from '@/features/knowledge/model/entry'
import type { RecordState } from '@/features/knowledge/model/version'
import type { ProjectComponent } from '@/features/project/model/project-component'
import type { ProjectSection } from '@/features/project/model/project-section'
import type { SectionContext } from '@/features/project/model/section-context'

/** The knowledge base as it is, which an out of date change and a page removal are read against. */
export interface CurrentKnowledge {
  readonly sections: readonly ProjectSection[]
  readonly contexts: readonly SectionContext[]
  readonly entries: readonly Entry[]
  readonly components: readonly ProjectComponent[]
  readonly blueprint: string
}

/** A change as it is read: its snapshots, and whether its record has moved on since it was proposed. */
export type DetailedChange = KnowledgeChange & { readonly stale: boolean }

export interface Fact {
  readonly label: string
  readonly value: string
  readonly code: boolean
}

/** How a change is shown: one text coming or going, the fields of a record, or two texts side by side. */
export type ChangeDetail =
  | {
      readonly kind: 'block'
      readonly title: string
      readonly tone: 'added' | 'removed'
      readonly text: string
      /** The entries a page removal takes with it. */
      readonly alsoRemoved: readonly Entry[]
    }
  | { readonly kind: 'facts'; readonly title: string; readonly facts: readonly Fact[]; readonly markdown: string | null }
  | {
      readonly kind: 'comparison'
      readonly lead: string | null
      readonly renames: readonly string[]
      readonly before: string
      readonly after: string
      readonly beforeTitle: string
      readonly afterTitle: string
    }

/** `applied` words a change already written: a record that was removed rather than one that would be. */
export function detailOf(change: DetailedChange, now: CurrentKnowledge, applied = false): ChangeDetail {
  if (change.action === 'ADD') return recordDetail(change.after, 'added', [], applied)
  const held = currentOf(change.before, now)
  if (change.action === 'REMOVE') {
    return recordDetail((change.stale && held) || change.before, 'removed', entriesOnRemovedPage(change, now), applied)
  }
  return comparisonOf(change, held, applied)
}

function comparisonOf(change: DetailedChange, held: KnowledgeSnapshot | null, applied: boolean): ChangeDetail {
  const from = (change.stale && held) || change.before
  const to = change.after
  if (!from || !to) return recordDetail(to ?? from, 'added', [], applied)
  return {
    kind: 'comparison',
    lead: leadOf(change, held),
    renames: renames(from, to),
    before: textOf(from),
    after: textOf(to),
    beforeTitle: applied ? 'Before the restructure' : 'Now',
    afterTitle: applied ? 'After the restructure' : 'After you accept'
  }
}

function leadOf(change: DetailedChange, held: KnowledgeSnapshot | null): string | null {
  if (!change.stale) return null
  const word = SUBJECT_WORD[change.subject]
  return held
    ? `The ${word} as it is now, against what was proposed.`
    : `This ${word} is gone. The comparison is against what the change started from.`
}

function renames(from: KnowledgeSnapshot, to: KnowledgeSnapshot): string[] {
  if (from.subject === 'COORDINATE' || to.subject === 'COORDINATE') return []
  const named = renamesOf(recordStateOf(from), recordStateOf(to), 'Accepting')
  if (from.subject === 'PAGE' && to.subject === 'PAGE' && from.area !== to.area) {
    return [...named, `Accepting moves the page from ${from.area} to ${to.area}.`]
  }
  return named
}

function recordStateOf(snapshot: Exclude<KnowledgeSnapshot, CoordinateSnapshot>): RecordState {
  return snapshot.subject === 'PAGE' ? { ...snapshot, entries: [] } : snapshot
}

function textOf(snapshot: KnowledgeSnapshot): string {
  if (snapshot.subject !== 'COORDINATE') return proseOf(recordStateOf(snapshot))
  return entryFacts(snapshot)
    .map((fact) => `${fact.label}: ${fact.value}`)
    .join('\n')
}

function recordDetail(snapshot: KnowledgeSnapshot | null, tone: 'added' | 'removed', alsoRemoved: readonly Entry[], applied: boolean): ChangeDetail {
  const verb = `${applied ? 'was' : 'would be'} ${tone === 'added' ? 'added' : 'removed'}`
  if (snapshot?.subject === 'COORDINATE') {
    return { kind: 'facts', title: `Entry that ${verb}`, facts: entryFacts(snapshot), markdown: null }
  }
  if (snapshot?.subject === 'COMPONENT') {
    const facts = [fact('Name', snapshot.name), fact('Folder', snapshot.folder, true), fact('Summary', snapshot.summary)]
    return { kind: 'facts', title: `Component that ${verb}`, facts: facts.filter(hasValue), markdown: snapshot.description }
  }
  const place = tone === 'added' && snapshot?.subject === 'PAGE' ? ` to ${snapshot.area}` : ''
  const word = snapshot?.subject === 'BLUEPRINT' ? 'Blueprint' : 'Page'
  const text = snapshot ? proseOf(recordStateOf(snapshot)) : ''
  return { kind: 'block', title: `${word} that ${verb}${place}`, tone, text, alsoRemoved }
}

function entryFacts(entry: CoordinateSnapshot): Fact[] {
  return [
    fact('Page', entry.page),
    fact('Name', entry.name),
    fact('Address', entry.address, true),
    fact('Environment', entry.environment),
    fact('Note', entry.note),
    fact('Connection', entry.connection ?? '')
  ].filter(hasValue)
}

function fact(label: string, value: string, code = false): Fact {
  return { label, value, code }
}

function hasValue(candidate: Fact): boolean {
  return candidate.value !== ''
}

function entriesOnRemovedPage(change: DetailedChange, now: CurrentKnowledge): readonly Entry[] {
  if (change.subject !== 'PAGE') return []
  const page = now.sections.find((section) => sameName(section.title, change.title))
  return page ? now.entries.filter((entry) => entry.sectionId === page.id) : []
}

/** The record a change started from, as the project holds it now. */
function currentOf(before: KnowledgeSnapshot | null, now: CurrentKnowledge): KnowledgeSnapshot | null {
  if (!before) return null
  if (before.subject === 'BLUEPRINT') return { subject: 'BLUEPRINT', markdown: now.blueprint }
  if (before.subject === 'PAGE') return currentPage(before.title, now)
  if (before.subject === 'COMPONENT') {
    const held = now.components.find((component) => sameName(component.name, before.name))
    return held ? { subject: 'COMPONENT', name: held.name, folder: held.folder, summary: held.summary, description: held.description } : null
  }
  return currentEntry(before, now)
}

function currentPage(title: string, now: CurrentKnowledge): KnowledgeSnapshot | null {
  const held = now.sections.find((section) => sameName(section.title, title))
  if (!held) return null
  const area = now.contexts.find((context) => context.id === held.contextId)?.title ?? ''
  return { subject: 'PAGE', title: held.title, area, body: held.bodyMarkdown }
}

function currentEntry(before: CoordinateSnapshot, now: CurrentKnowledge): KnowledgeSnapshot | null {
  const held = now.entries.find((entry) => sameName(entry.name, before.name) && sameName(entry.environment, before.environment))
  if (!held) return null
  const page = now.sections.find((section) => section.id === held.sectionId)?.title ?? before.page
  return {
    subject: 'COORDINATE',
    page,
    pageId: held.sectionId,
    name: held.name,
    environment: held.environment,
    address: held.address,
    note: held.note,
    connection: held.connectionLabel
  }
}

function sameName(one: string, other: string): boolean {
  return one.toLowerCase() === other.toLowerCase()
}
