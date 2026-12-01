import { describe, expect, it } from 'vitest'
import { groupComponents, initiallyOpenKeys } from '@/features/project/lib/component-groups'
import type { ProjectComponent } from '@/features/project/model/project-component'
import type { ProjectComponentId } from '@/model/branded'

const ROOT = '/work/shop'

function component(name: string, folder: string): ProjectComponent {
  return { id: name as ProjectComponentId, name, folder } as ProjectComponent
}

describe('grouping components by their folder', () => {
  it('groups what shares a parent folder below the project folder, in the order of the first member', () => {
    const grouped = groupComponents(
      [component('web', `${ROOT}/apps/web`), component('api', `${ROOT}/services/api`), component('admin', `${ROOT}/apps/admin`), component('billing', `${ROOT}/services/billing`)],
      ROOT
    )

    expect(grouped.groups.map((group) => [group.label, group.components.map((c) => c.name)])).toEqual([
      ['apps', ['web', 'admin']],
      ['services', ['api', 'billing']]
    ])
    expect(grouped.lone).toEqual([])
  })

  it('names a nested parent by its path and a component beside the project folder by the project root', () => {
    const grouped = groupComponents(
      [component('money', `${ROOT}/libs/core/money`), component('ids', `${ROOT}/libs/core/ids`), component('web', `${ROOT}/web`), component('cli', `${ROOT}/cli`)],
      ROOT
    )

    expect(grouped.groups.map((group) => group.label)).toEqual(['libs/core', 'Project root'])
  })

  it('leaves a folder with one component out of the groups, hinting where it lives', () => {
    const grouped = groupComponents(
      [component('web', `${ROOT}/apps/web`), component('admin', `${ROOT}/apps/admin`), component('bot', `${ROOT}/ops/bot`), component('workspace', ROOT)],
      ROOT
    )

    expect(grouped.groups.map((group) => group.label)).toEqual(['apps'])
    expect(grouped.lone.map((lone) => [lone.component.name, lone.where])).toEqual([
      ['bot', 'ops'],
      ['workspace', 'root']
    ])
  })

  it('groups a component outside the project folder by the name of its parent folder', () => {
    const grouped = groupComponents([component('site', '/blog/starter/site'), component('docs', '/blog/starter/docs'), component('api', '/work/other/api')], ROOT)

    expect(grouped.groups.map((group) => group.label)).toEqual(['starter'])
    expect(grouped.lone.map((lone) => [lone.component.name, lone.where])).toEqual([['api', 'other']])
  })

  it('groups by absolute parent folder while the project has no folder', () => {
    const grouped = groupComponents([component('a', '/x/one/a'), component('b', '/x/one/b')], null)

    expect(grouped.groups.map((group) => group.label)).toEqual(['one'])
  })
})

describe('the groups open when the rail first shows', () => {
  const few = groupComponents([component('web', `${ROOT}/apps/web`), component('admin', `${ROOT}/apps/admin`), component('api', `${ROOT}/services/api`), component('billing', `${ROOT}/services/billing`)], ROOT)
  const many = groupComponents(
    Array.from({ length: 10 }, (_, index) => component(`c${index}`, `${ROOT}/${index < 5 ? 'apps' : 'services'}/c${index}`)),
    ROOT
  )

  it('are all of them while the list is short', () => {
    expect([...initiallyOpenKeys(few, null)]).toEqual(['apps', 'services'])
  })

  it('are only the one holding the open component once the list is long', () => {
    expect([...initiallyOpenKeys(many, 'c7' as ProjectComponentId)]).toEqual(['services'])
    expect([...initiallyOpenKeys(many, null)]).toEqual([])
  })
})
