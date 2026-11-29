import { describe, expect, it } from 'vitest'
import { detailOf, type CurrentKnowledge } from '@/features/knowledge/lib/change-detail'
import { component, entry, operations, page, pageRewrite } from './knowledge-fixtures'

const now: CurrentKnowledge = {
  sections: [page('s-1', 'Setup', 0, 'Edited by hand.')],
  contexts: [operations],
  entries: [entry('dashboard', { environment: 'production', address: 'https://grafana.vega.example/new' })],
  components: [component('api')],
  blueprint: 'The blueprint now.'
}

describe('how a change is shown', () => {
  it('compares an out of date change with the record as it is now', () => {
    const detail = detailOf(pageRewrite('c-1', 'setup', { stale: true }), now)

    expect(detail).toMatchObject({ kind: 'comparison', before: 'Edited by hand.', after: 'New text.', lead: 'The page as it is now, against what was proposed.' })
  })

  it('says when the record an out of date change started from is gone', () => {
    const detail = detailOf(pageRewrite('c-1', 'Gone', { stale: true }), now)

    expect(detail).toMatchObject({ before: 'Text.', lead: 'This page is gone. The comparison is against what the change started from.' })
  })

  it('puts a new title and area into words', () => {
    const detail = detailOf(
      pageRewrite('c-1', 'Setup', { after: { subject: 'PAGE', title: 'Local setup', area: 'Development', body: 'Text.' } }),
      now
    )

    expect(detail).toMatchObject({
      renames: ['Accepting changes the title from Setup to Local setup.', 'Accepting moves the page from Operations to Development.']
    })
  })

  it('compares an entry field by field', () => {
    const held = {
      subject: 'COORDINATE' as const, page: 'Setup', pageId: null, name: 'dashboard', environment: 'production',
      address: 'https://grafana.vega.example/old', note: '', connection: null
    }
    const detail = detailOf(
      pageRewrite('c-1', 'dashboard (production)', { subject: 'COORDINATE', before: held, after: { ...held, note: 'Latency' } }),
      now
    )

    expect(detail).toMatchObject({
      kind: 'comparison',
      before: 'Page: Setup\nName: dashboard\nAddress: https://grafana.vega.example/old\nEnvironment: production',
      after: 'Page: Setup\nName: dashboard\nAddress: https://grafana.vega.example/old\nEnvironment: production\nNote: Latency'
    })
  })

  it('lists the fields of a component that would be added', () => {
    const added = { subject: 'COMPONENT' as const, name: 'relay', folder: 'services/relay', summary: 'Forwards alerts.', description: '## What it does' }

    const detail = detailOf(pageRewrite('c-1', 'relay', { subject: 'COMPONENT', action: 'ADD', before: null, after: added }), now)

    expect(detail).toMatchObject({ kind: 'facts', title: 'Component that would be added', markdown: '## What it does' })
  })

  it('compares a blueprint rewrite', () => {
    const detail = detailOf(
      pageRewrite('c-1', 'Blueprint', {
        subject: 'BLUEPRINT',
        before: { subject: 'BLUEPRINT', markdown: 'The blueprint now.' },
        after: { subject: 'BLUEPRINT', markdown: 'Shorter.' }
      }),
      now
    )

    expect(detail).toMatchObject({ kind: 'comparison', before: 'The blueprint now.', after: 'Shorter.', lead: null })
  })

  it('names where a new page would go', () => {
    const added = { subject: 'PAGE' as const, title: 'Alerting', area: 'Operations', body: 'Alerts.' }

    const detail = detailOf(pageRewrite('c-1', 'Alerting', { action: 'ADD', before: null, after: added }), now)

    expect(detail).toMatchObject({ kind: 'block', tone: 'added', title: 'Page that would be added to Operations', text: 'Alerts.' })
  })
})
