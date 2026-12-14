import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { setPreferredProvider } from '@/common/config/session-launch'
import { fetchTerminals } from '@/features/claude/api/terminal.api'
import TerminalPane from '@/features/claude/components/TerminalPane.vue'
import type { TaskId } from '@/model/branded'
import { useConsoleStore } from '@/stores/console.store'
import { installStorage } from '../../support/memoryStorage'
import { taskFixture } from '../../support/taskFixture'

vi.mock('@/features/claude/api/terminal.api', () => ({ fetchTerminals: vi.fn() }))
vi.mock('@/features/claude/components/AsyncTerminalScreen', () => ({
  AsyncTerminalScreen: { render: () => null }
}))

it('updates the terminal Run here mark when the selected provider changes', async () => {
  installStorage()
  setActivePinia(createPinia())
  vi.mocked(fetchTerminals).mockResolvedValue([])
  setPreferredProvider('CLAUDE')
  const task = { ...taskFixture('task-1' as TaskId), projectRepoFolder: '/code/vega' }
  const store = useConsoleStore()
  store.tasks = [task]
  store.selectTask(task.id)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', name: 'console', component: { render: () => null } }]
  })
  await router.push('/')

  const pane = mount(TerminalPane, { global: { plugins: [router], stubs: { RouterLink: RouterLinkStub } } })
  await flushPromises()
  const button = pane.get('[data-testid="terminal-open"]')
  expect(button.get('svg[data-provider]').attributes('data-provider')).toBe('CLAUDE')

  setPreferredProvider('ANTIGRAVITY')
  await flushPromises()

  expect(button.get('svg[data-provider]').attributes('data-provider')).toBe('ANTIGRAVITY')
  pane.unmount()
})
