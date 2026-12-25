import { describe, expect, it } from 'vitest'
import { clashesAsDiscussion, opensBesideItsSubject, sameDiscussion } from '@/features/claude/lib/page-discussion'
import { changeTargetOf, isDiscussable, pageTargetOf, subjectOf, submittedChangeOf } from '@/features/knowledge/lib/page-discussion'
import type { PageDiscussionTarget } from '@/features/claude/model/terminal'
import { asKnowledgeRunId } from '@/model/branded'
import { page, pageRewrite } from './knowledge-fixtures'

const SAVED = page('s-1', 'Deploying to prod-eu')
const rewrite = pageRewrite('c-1', 'Deploying to prod-eu', { updatedAt: '2026-11-20T10:30:00Z' })
const STARTED = '2026-11-20T10:10:00Z'

describe('knowledge_page_discussion targets', () => {
  it('names a saved page by its section and a proposal by its change', () => {
    expect(pageTargetOf(SAVED)).toEqual({ kind: 'page', id: 's-1' })
    expect(changeTargetOf(rewrite)).toEqual({ kind: 'change', id: 'c-1' })
  })

  it('tells one subject from another by kind and id', () => {
    const asPage: PageDiscussionTarget = pageTargetOf(SAVED)

    expect(sameDiscussion(asPage, pageTargetOf(SAVED))).toBe(true)
    expect(sameDiscussion(asPage, changeTargetOf(rewrite))).toBe(false)
    expect(sameDiscussion(asPage, null)).toBe(false)
    expect(sameDiscussion(null, undefined)).toBe(true)
  })

  it('clashes a page discussion with another subject or mode in either direction, never with itself', () => {
    const running = { mode: 'DISCUSS_PAGE', discussion: pageTargetOf(SAVED) } as const

    expect(clashesAsDiscussion(running, { mode: 'DISCUSS_PAGE', discussion: pageTargetOf(SAVED) })).toBe(false)
    expect(clashesAsDiscussion(running, { mode: 'DISCUSS_PAGE', discussion: changeTargetOf(rewrite) })).toBe(true)
    expect(clashesAsDiscussion(running, { mode: 'HARVEST' })).toBe(true)
    expect(clashesAsDiscussion({ mode: 'HARVEST' }, { mode: 'DISCUSS_PAGE', discussion: pageTargetOf(SAVED) })).toBe(true)
    expect(clashesAsDiscussion({ mode: 'HARVEST' }, { mode: 'HARVEST' })).toBe(false)
  })

  it('clashes a knowledge discussion with any other session in either direction, never with itself', () => {
    const running = { mode: 'DISCUSS_KNOWLEDGE' } as const
    const onPage = { mode: 'DISCUSS_PAGE', discussion: pageTargetOf(SAVED) } as const

    expect(clashesAsDiscussion(running, { mode: 'DISCUSS_KNOWLEDGE' })).toBe(false)
    expect(clashesAsDiscussion(running, { mode: 'CONSOLIDATE' })).toBe(true)
    expect(clashesAsDiscussion(running, onPage)).toBe(true)
    expect(clashesAsDiscussion({ mode: 'CONSOLIDATE' }, { mode: 'DISCUSS_KNOWLEDGE' })).toBe(true)
    expect(clashesAsDiscussion(onPage, { mode: 'DISCUSS_KNOWLEDGE' })).toBe(true)
  })
})

describe('a principle discussion', () => {
  it('shares its project with no other session, not even another principle discussion', () => {
    const running = { mode: 'DISCUSS_PRINCIPLE' } as const

    expect(clashesAsDiscussion(running, { mode: 'DISCUSS_PRINCIPLE' })).toBe(true)
    expect(clashesAsDiscussion(running, { mode: 'HARVEST' })).toBe(true)
    expect(clashesAsDiscussion({ mode: 'HARVEST' }, { mode: 'DISCUSS_PRINCIPLE' })).toBe(true)
    expect(clashesAsDiscussion({ mode: 'DISCUSS_KNOWLEDGE' }, { mode: 'DISCUSS_PRINCIPLE' })).toBe(true)
  })

  it('opens beside its subject, as a page discussion does and a talk does not', () => {
    expect(opensBesideItsSubject({ mode: 'DISCUSS_PRINCIPLE' })).toBe(true)
    expect(opensBesideItsSubject({ mode: 'DISCUSS_PAGE', discussion: pageTargetOf(SAVED) })).toBe(true)
    expect(opensBesideItsSubject({ mode: 'DISCUSS_KNOWLEDGE' })).toBe(false)
  })
})

describe('knowledge_page_discussion eligibility', () => {
  it('offers a standalone waiting page add or rewrite', () => {
    expect(isDiscussable(rewrite)).toBe(true)
    expect(isDiscussable(pageRewrite('c-2', 'New', { action: 'ADD', before: null }))).toBe(true)
  })

  it.each([
    ['a removal', { action: 'REMOVE' as const }],
    ['a change of a restructure run', { runId: asKnowledgeRunId('r-1') }],
    ['an entry', { subject: 'COORDINATE' as const }]
  ])('does not offer %s', (_name, over) => {
    expect(isDiscussable(pageRewrite('c-3', 'Other', over))).toBe(false)
  })
})

describe('knowledge_page_discussion subject', () => {
  const sources = { pages: [{ id: 's-1', title: 'Deploying to prod-eu', area: 'Operations' }], changes: [rewrite] }

  it('names a saved page with its area and a waiting proposal with what it does', () => {
    expect(subjectOf(pageTargetOf(SAVED), sources)).toEqual({ title: 'Deploying to prod-eu', kind: 'Saved page', area: 'Operations' })
    expect(subjectOf(changeTargetOf(rewrite), sources)).toEqual({
      title: 'Deploying to prod-eu',
      kind: 'Waiting proposal · Rewrite page',
      area: 'Operations'
    })
  })

  it('names a decided proposal as reviewed and a missing record as nothing', () => {
    const decided = { ...rewrite, state: 'ACCEPTED' as const }

    expect(subjectOf(changeTargetOf(decided), { ...sources, changes: [decided] })?.kind).toBe('Reviewed proposal')
    expect(subjectOf(pageTargetOf(page('s-9', 'Gone')), sources)).toBeNull()
  })
})

describe('knowledge_page_discussion review link', () => {
  const asPage = { discussion: pageTargetOf(SAVED), startedAt: STARTED }
  const asChange = { discussion: changeTargetOf(rewrite), startedAt: STARTED }

  it('points a saved page at the rewrite that waits for it since the session started', () => {
    expect(submittedChangeOf(asPage, [rewrite], 'Deploying to prod-eu')).toBe('c-1')
  })

  it('points a proposal at itself once it has been revised', () => {
    expect(submittedChangeOf(asChange, [rewrite], null)).toBe('c-1')
  })

  it('stays silent before the session has produced anything', () => {
    const untouched = { ...rewrite, updatedAt: '2026-11-20T10:00:00Z' }

    expect(submittedChangeOf(asChange, [untouched], null)).toBeNull()
    expect(submittedChangeOf(asPage, [], 'Deploying to prod-eu')).toBeNull()
    expect(submittedChangeOf({ discussion: undefined, startedAt: STARTED }, [rewrite], null)).toBeNull()
  })

  it('does not lead a saved page to a waiting removal', () => {
    const removal = { ...rewrite, action: 'REMOVE' as const }

    expect(submittedChangeOf(asPage, [removal], 'Deploying to prod-eu')).toBeNull()
  })
})
