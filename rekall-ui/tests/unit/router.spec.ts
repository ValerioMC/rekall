import { describe, expect, it } from 'vitest'
import { router } from '@/router'

async function arriveAt(path: string) {
  await router.push(path)
  return router.currentRoute.value
}

describe('the console\'s addresses', () => {
  it('opens the project list from the root', async () => {
    expect((await arriveAt('/')).name).toBe('projects')
  })

  it('shows a project\'s summary beside the tree, apart from its page', () => {
    expect(router.resolve('/summary/p-1').name).toBe('project-summary')
    expect(router.resolve('/projects/p-1').name).toBe('project-detail')
  })

  it('keeps the catalog screens under one shell, so the tree stays while the pane changes', () => {
    const shells = ['/projects', '/summary/p-1', '/companies/c-1', '/connections/k-1'].map(
      (path) => router.resolve(path).matched[0]
    )

    expect(new Set(shells).size).toBe(1)
  })

  it('sends a company\'s old connections address to the table narrowed to it', async () => {
    const arrived = await arriveAt('/companies/c-1/connections')

    expect(arrived.fullPath).toBe('/connections?company=c-1')
  })
})
