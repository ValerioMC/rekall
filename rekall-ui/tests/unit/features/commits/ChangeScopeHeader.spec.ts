import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ChangeScopeHeader from '@/features/commits/components/ChangeScopeHeader.vue'
import type { ChangeSource } from '@/features/commits/lib/change-sources'
import { ALL_CHANGES } from '@/features/commits/model/changeScope'

const repository = { id: 'project', name: 'rekall', kind: 'project' } as ChangeSource['repository']

function source(hash: string, changes: Partial<ChangeSource> = {}): ChangeSource {
  return {
    id: hash,
    repository,
    kind: 'commit',
    commitHash: hash,
    subject: 'a change',
    stepId: null,
    loggedAt: null,
    available: true,
    truncated: false,
    files: [],
    ...changes
  }
}

function render(sources: readonly ChangeSource[]) {
  return mount(ChangeScopeHeader, {
    props: {
      scope: ALL_CHANGES,
      sources,
      totals: { files: 0, additions: 0, deletions: 0, commits: sources.length },
      repositoryCount: 1,
      stepTitles: new Map(),
      stepNumbers: new Map(),
      reference: null
    }
  })
}

describe('ChangeScopeHeader', () => {
  it('says once, in plain text, that the patches of several commits could not be read', () => {
    const header = render([source('08508f5aaaa', { available: false }), source('71acb2dbbbb', { available: false })])

    const notice = header.findAll('[data-testid="change-unreadable"]')
    expect(notice).toHaveLength(1)
    expect(notice[0]?.text()).toBe('No patch could be read for 08508f5 and 71acb2d: git no longer has them and no diff was stored.')
    expect(notice[0]?.classes()).not.toContain('text-warn')
  })

  it('says the same for one commit in the singular and stays silent when every patch was read', () => {
    expect(render([source('08508f5aaaa', { available: false })]).get('[data-testid="change-unreadable"]').text()).toContain('git no longer has it')
    expect(render([source('08508f5aaaa')]).find('[data-testid="change-unreadable"]').exists()).toBe(false)
  })
})
