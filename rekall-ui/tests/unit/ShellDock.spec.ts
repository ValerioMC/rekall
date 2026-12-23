import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ShellDock from '@/components/shell/ShellDock.vue'
import { useConsoleStore } from '@/stores/console.store'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useClaudeCommandUpdateStore } from '@/features/claude/store/claudeCommandUpdate.store'
import { useTalkStore } from '@/features/talk/store/talk.store'
import { useToastStore } from '@/stores/toast.store'
import { useOpenSession } from '@/features/claude/composables/useOpenSession'
import type { Terminal } from '@/features/claude/model/terminal'
import type { CompanyId, ProjectId, TaskId, TerminalId, TimeEntryId } from '@/model/branded'
import type { Company, Project, Task } from '@/features/catalog/model/catalog'
import type { TimeEntry } from '@/features/time/model/time-entry'

const terminalApi = {
  fetchTerminals: vi.fn(),
  openTerminal: vi.fn(),
  closeTerminal: vi.fn()
}

vi.mock('@/features/claude/api/terminal.api', () => ({
  fetchTerminals: (...a: unknown[]) => terminalApi.fetchTerminals(...a),
  openTerminal: (...a: unknown[]) => terminalApi.openTerminal(...a),
  closeTerminal: (...a: unknown[]) => terminalApi.closeTerminal(...a)
}))

const stopTimeEntry = vi.fn()

vi.mock('@/features/time/api/time-entries.api', () => ({
  fetchTimeEntries: vi.fn(),
  startTimeEntry: vi.fn(),
  stopTimeEntry: (...a: unknown[]) => stopTimeEntry(...a),
  editTimeEntry: vi.fn(),
  deleteTimeEntry: vi.fn()
}))

const recordLatestCommit = vi.fn()

vi.mock('@/features/commits/api/commitReference.api', () => ({
  recordLatestCommit: (...a: unknown[]) => recordLatestCommit(...a)
}))

const routeName = { value: 'projects' }
const push = vi.fn()

vi.mock('vue-router', () => ({
  useRoute: () => ({
    get name() {
      return routeName.value
    }
  }),
  useRouter: () => ({
    currentRoute: {
      get value() {
        return { name: routeName.value }
      }
    },
    push
  })
}))

const TASK = 't-1' as TaskId

const task: Task = {
  id: TASK,
  code: 'report-builder', label: 'report-builder',
  title: 'Report builder',
  status: 'IN_PROGRESS',
  description: null,
  projectId: 'p-1' as ProjectId,
  projectLabel: 'vega',
  projectTitle: 'Vega',
  companyName: 'Acme',
  projectRepoFolder: '/code/vega', projectLivePreview: false,
  documentCount: 0,
  stepCount: 0,
  stepsDone: 0,
  draftStepCount: 0,
  hasWrapup: false,
  reviewState: 'OPEN',
  reviewActive: true,
  claimedAt: null,
  acceptedAt: null,
  tagId: null,
  tagName: null,
  tagIcon: null,
  tagColor: null,
  graphLaidAt: null,
  releaseSkipped: false,
  kind: 'TASK',
  epicId: null, quick: false, autoAccepted: false, dependsOn: [], trackerIssueKey: null, trackerIssueUrl: null, trackerSyncError: null, trackerContentSynced: true, pullRequestNumber: null, pullRequestUrl: null, pullRequestFailure: null, pullRequestMergedAt: null,
  anchor: 'project:vega task:report-builder',
  updatedAt: '2026-09-10T10:00:00Z'
}

const company: Company = {
  id: 'c-1' as CompanyId,
  name: 'Acme',
  description: null,
  logoImageVersion: 'v1',
  projectCount: 1,
  taskCount: 1,
  updatedAt: '2026-09-10T10:00:00Z'
}

const project: Project = {
  id: 'p-1' as ProjectId,
  label: 'vega',
  taskKey: 'VG',
  title: 'Vega Platform',
  status: 'ACTIVE',
  icon: 'rocket',
  iconImageVersion: null,
  description: null,
  blueprintMarkdown: null,
  repoFolder: '/code/vega',
  autoCommit: false,
  mainBranch: null,
  pullRequestFlow: false,
  knowledgeProposals: true, reviewSessionWrites: false, autoApproveSteps: false, livePreview: false,
  companyId: company.id,
  companyName: company.name,
  taskCount: 1,
  anchor: 'project:vega',
  updatedAt: '2026-09-10T10:00:00Z'
}

function terminal(over: Partial<Terminal> = {}): Terminal {
  return {
    id: 'term-1' as TerminalId,
    projectId: 'p-1' as ProjectId,
    taskId: TASK,
    anchors: task.anchor,
    workingDir: '/code/vega',
    projectLabel: 'vega',
    taskCode: 'report-builder',
    taskTitle: 'Report builder',
    mode: 'WORK',
    provider: 'CLAUDE',
    skipPermissions: true,
    model: null,
    effort: null,
    kind: 'TERMINAL',
    live: true,
    awaitingPermission: false,
    worksSteps: false,
    chatState: null,
    startedAt: '2026-09-10T10:00:00Z',
    lastActivityAt: '2026-09-10T10:00:00Z',
    connections: [],
    ...over
  }
}

function running(over: Partial<TimeEntry> = {}): TimeEntry {
  return {
    id: 'time-1' as TimeEntryId,
    taskId: TASK,
    taskCode: 'report-builder',
    taskTitle: 'Report builder',
    projectLabel: 'vega',
    anchor: task.anchor,
    startedAt: '2026-09-10T10:00:00Z',
    stoppedAt: null,
    createdAt: '2026-09-10T10:00:00Z',
    updatedAt: '2026-09-10T10:00:00Z',
    ...over
  }
}

async function mountDock(open: Terminal[], entries: TimeEntry[] = []) {
  setActivePinia(createPinia())
  const console = useConsoleStore()
  const terminals = useTerminalStore()
  console.companies = [company]
  console.projects = [project]
  console.tasks = [task]
  console.timeEntries = entries
  terminals.terminals = open
  const wrapper = mount(ShellDock, { attachTo: document.body, global: { stubs: { RouterLink: true, TerminalScreen: true } } })
  await flushPromises()
  return { wrapper, console, terminals }
}

function threeTasks(): Terminal[] {
  return [
    terminal(),
    terminal({ id: 'term-2' as TerminalId, taskId: 't-2' as TaskId, taskCode: 'VG-2' }),
    terminal({ id: 'term-3' as TerminalId, taskId: 't-3' as TaskId, taskCode: 'VG-3' })
  ]
}

function giveTheBarRoom(room: number): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const width = this.hasAttribute('data-dock-track-segment') ? 200 : this.hasAttribute('data-dock-track-more') ? 48 : 0
    return { width } as DOMRect
  })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.getAttribute('data-testid') === 'shell-dock-controls' ? room : 0
  })
}

async function openSessions(wrapper: VueWrapper): Promise<void> {
  await wrapper.get('[data-testid="terminal-dock-toggle"]').trigger('click')
  const allSessions = wrapper.find('[data-testid="thread-peek-all"]')
  if (allSessions.exists()) await allSessions.trigger('click')
}

class QuietEventSource {
  static readonly CONNECTING = 0
  readyState = 0
  onopen: (() => void) | null = null
  onmessage: ((message: MessageEvent<string>) => void) | null = null
  onerror: (() => void) | null = null
  close(): void {}
}

describe('ShellDock', () => {
  beforeEach(() => {
    Object.values(terminalApi).forEach((fn) => fn.mockReset())
    terminalApi.closeTerminal.mockResolvedValue(undefined)
    stopTimeEntry.mockReset()
    recordLatestCommit.mockReset()
    routeName.value = 'projects'
    push.mockReset()
    vi.stubGlobal('EventSource', QuietEventSource)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  describe('the bar', () => {
    it('identifies both providers in the session dock', async () => {
    const { wrapper } = await mountDock([
      terminal(),
      terminal({ id: 'term-2' as TerminalId, provider: 'CODEX', kind: 'CHAT' })
    ])
    await openSessions(wrapper)

    const labels = wrapper.findAll('[data-testid="terminal-dock-provider"]').map((row) => row.text())
    expect(labels).toEqual(['Claude Code', 'Codex'])
    wrapper.unmount()
  })

  it('renders nothing when nothing runs and no session is live', async () => {
      const { wrapper } = await mountDock([terminal({ live: false })])
      expect(wrapper.find('[data-testid="shell-dock"]').exists()).toBe(false)
    })

    it('shows only the sessions segment when sessions alone are live', async () => {
      const { wrapper } = await mountDock([terminal()])
      expect(wrapper.find('[data-testid="terminal-dock-toggle"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="running-dock-toggle"]').exists()).toBe(false)
    })

    it('leaves out the session of an open talk, which its own panel shows, until the talk closes', async () => {
      const { wrapper } = await mountDock([terminal({ kind: 'CHAT', mode: 'DISCUSS' })])
      const talk = useTalkStore()
      talk.open({ kind: 'task', taskId: TASK })
      await flushPromises()
      expect(wrapper.find('[data-testid="terminal-dock-toggle"]').exists()).toBe(false)

      talk.close()
      await flushPromises()
      expect(wrapper.find('[data-testid="terminal-dock-toggle"]').exists()).toBe(true)
      wrapper.unmount()
    })

    it('leaves out only the knowledge talk of a project, and brings it back when the talk closes', async () => {
      const onProject: Partial<Terminal> = { taskId: null, taskCode: null, taskTitle: null, kind: 'CHAT' }
      const { wrapper } = await mountDock([
        terminal({ ...onProject, id: 'talk' as TerminalId, mode: 'DISCUSS_KNOWLEDGE' }),
        terminal({ ...onProject, id: 'other' as TerminalId, mode: 'CONSOLIDATE', projectId: 'p-2' as ProjectId, projectLabel: 'lyra' })
      ])
      const talk = useTalkStore()
      talk.open({ kind: 'knowledge', projectId: 'p-1' as ProjectId })
      await flushPromises()
      expect(wrapper.get('[data-testid="shell-dock-bar"]').text()).toContain('lyra')
      expect(wrapper.get('[data-testid="shell-dock-controls"]').text()).not.toContain('vega')

      talk.close()
      await flushPromises()
      expect(wrapper.get('[data-testid="shell-dock-controls"]').text()).toContain('vega')
      wrapper.unmount()
    })

    it('shows only the running segment when timers alone are live', async () => {
      const { wrapper } = await mountDock([], [running()])
      expect(wrapper.find('[data-testid="running-dock-toggle"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="terminal-dock-toggle"]').exists()).toBe(false)
    })

    it('shows the commands update on its own while the server replaces the /rk commands', async () => {
      const { wrapper } = await mountDock([])
      useClaudeCommandUpdateStore().commandUpdate = { state: 'UPDATING' }
      await flushPromises()

      const segment = wrapper.get('[data-testid="command-update-dock"]')
      expect(segment.text()).toBe('rk commands updating')
      expect(segment.find('[data-testid="step-seal"]').attributes('data-state')).toBe('RUNNING')
      expect(segment.element.tagName).toBe('SPAN')
    })

    it('puts the commands update before the other segments', async () => {
      const { wrapper } = await mountDock([terminal()])
      useClaudeCommandUpdateStore().commandUpdate = { state: 'UPDATING' }
      await flushPromises()

      const bar = wrapper.get('[data-testid="shell-dock-bar"]').element
      expect(bar.firstElementChild?.getAttribute('data-testid')).toBe('command-update-dock')
      expect(wrapper.find('[data-testid="terminal-dock-toggle"]').exists()).toBe(true)
    })

    it('leaves the dock when the update ends', async () => {
      const { wrapper } = await mountDock([])
      const update = useClaudeCommandUpdateStore()
      update.commandUpdate = { state: 'UPDATING' }
      await flushPromises()

      update.commandUpdate = { state: 'UPDATED' }
      await flushPromises()

      expect(wrapper.find('[data-testid="shell-dock"]').exists()).toBe(false)
    })

    it('holds progress and session controls in one row below the panels', async () => {
      const { wrapper } = await mountDock([terminal()], [running()])
      const controls = wrapper.get('[data-testid="shell-dock-controls"]')
      expect(controls.find('[data-testid="terminal-dock-toggle"]').exists()).toBe(true)
      await controls.get('[data-testid="running-dock-toggle"]').trigger('click')
      expect(wrapper.find('#dock-panel-running').exists()).toBe(true)
      expect(controls.find('#dock-panel-running').exists()).toBe(false)
    })

    it('shows the task a session works on, its code and what it is doing', async () => {
      const { wrapper } = await mountDock([terminal()])

      expect(wrapper.get('[data-testid="dock-status-code"]').text()).toBe(task.code)
      expect(wrapper.get('[data-testid="dock-status-state"]').text()).toBe('Working')
    })

    it('shows one status for the two sessions of one task', async () => {
      const { wrapper } = await mountDock([terminal(), terminal({ id: 'term-2' as TerminalId })])

      expect(wrapper.findAll('[data-testid="dock-status"]')).toHaveLength(1)
      expect(wrapper.find('[data-testid="dock-status-more"]').exists()).toBe(false)
    })

    it('shows every session when the bar has room for them all', async () => {
      giveTheBarRoom(700)
      const { wrapper } = await mountDock(threeTasks())
      const bar = wrapper.get('[data-testid="shell-dock-bar"]')

      expect(bar.findAll('[data-testid="dock-status"]')).toHaveLength(1)
      expect(bar.findAll('[data-testid="dock-status-next"]')).toHaveLength(2)
      expect(bar.find('[data-testid="dock-status-more"]').exists()).toBe(false)
    })

    it('shows the next task as a piece of the same bar and counts the rest when the bar is narrower', async () => {
      giveTheBarRoom(500)
      const { wrapper } = await mountDock(threeTasks())
      const bar = wrapper.get('[data-testid="shell-dock-bar"]')

      expect(bar.findAll('[data-testid="dock-status"]')).toHaveLength(1)
      expect(bar.findAll('[data-testid="dock-status-next"]')).toHaveLength(1)
      expect(bar.get('[data-testid="dock-status-others"]').text()).toBe('+1')
    })

    it('measures the invisible track without a second set of test ids', async () => {
      giveTheBarRoom(500)
      const { wrapper } = await mountDock(threeTasks())

      expect(wrapper.findAll('[data-testid="dock-status-code"]')).toHaveLength(2)
      expect(wrapper.findAll('[data-dock-track-segment]')).toHaveLength(3)
    })

    it('gives the whole row one height, set on the bar and on no piece', async () => {
      const { wrapper } = await mountDock([terminal(), terminal({ id: 'term-2' as TerminalId, taskId: 't-2' as TaskId, taskCode: 'VG-2' })], [running()])
      const bar = wrapper.get('[data-testid="shell-dock-bar"]')

      expect(bar.classes()).toContain('h-row')
      const heights = Array.from(bar.element.children).flatMap((piece) => Array.from(piece.classList).filter((name) => /^(h|min-h|max-h)-/.test(name)))
      expect(heights).toEqual([])
    })

    describe('pressing a segment', () => {
      const second = terminal({ id: 'term-2' as TerminalId, taskId: 't-2' as TaskId, taskCode: 'VG-2' })

      it('opens the peek of the second segment, not the list', async () => {
        const { wrapper } = await mountDock([terminal(), second])

        await wrapper.get('[data-testid="dock-status-next-toggle"]').trigger('click')

        expect(wrapper.get('[data-testid="thread-peek-code"]').text()).toBe('VG-2')
        expect(wrapper.find('#dock-panel-sessions').exists()).toBe(false)
      })

      it('closes the peek on a second press of the same segment', async () => {
        const { wrapper } = await mountDock([terminal(), second])
        const next = wrapper.get('[data-testid="dock-status-next-toggle"]')

        await next.trigger('click')
        await next.trigger('click')

        expect(wrapper.find('[data-testid="thread-peek"]').exists()).toBe(false)
      })

      it('swaps the peek for the other segment pressed', async () => {
        const { wrapper } = await mountDock([terminal(), second])

        await wrapper.get('[data-testid="dock-status-next-toggle"]').trigger('click')
        await wrapper.get('[data-testid="terminal-dock-toggle"]').trigger('click')
        await flushPromises()

        expect(wrapper.findAll('[data-testid="thread-peek"]')).toHaveLength(1)
        expect(wrapper.get('[data-testid="thread-peek-code"]').text()).toBe(task.code)
      })

      it('lights only the segment whose peek is open', async () => {
        const { wrapper } = await mountDock([terminal(), second])

        await wrapper.get('[data-testid="dock-status-next-toggle"]').trigger('click')

        expect(wrapper.get('[data-testid="dock-status-next-toggle"]').attributes('aria-expanded')).toBe('true')
        expect(wrapper.get('[data-testid="terminal-dock-toggle"]').attributes('aria-expanded')).toBe('false')
      })

      it('opens the list from +N', async () => {
        giveTheBarRoom(500)
        const { wrapper } = await mountDock(threeTasks())

        await wrapper.get('[data-testid="dock-status-more"]').trigger('click')

        expect(wrapper.find('#dock-panel-sessions').exists()).toBe(true)
        expect(wrapper.find('[data-testid="thread-peek"]').exists()).toBe(false)
      })

      it('puts the peek down when its session ends', async () => {
        const { wrapper, terminals } = await mountDock([terminal(), second])
        await wrapper.get('[data-testid="dock-status-next-toggle"]').trigger('click')

        terminals.terminals = [terminal()]
        await flushPromises()

        expect(wrapper.find('[data-testid="thread-peek"]').exists()).toBe(false)
      })

      it('keeps the peek open when a narrower bar folds its segment into +N', async () => {
        const { wrapper, terminals } = await mountDock(threeTasks())
        await wrapper.get('[data-testid="dock-status-next-toggle"]').trigger('click')

        giveTheBarRoom(300)
        terminals.terminals = [...threeTasks()]
        await flushPromises()

        expect(wrapper.find('[data-testid="thread-peek"]').exists()).toBe(true)
      })

      it('opens the list from a segment of a project session with no task', async () => {
        const { wrapper } = await mountDock([terminal(), terminal({ id: 'term-2' as TerminalId, taskId: null })])

        await wrapper.get('[data-testid="dock-status-next-toggle"]').trigger('click')

        expect(wrapper.find('#dock-panel-sessions').exists()).toBe(true)
        expect(wrapper.find('[data-testid="thread-peek"]').exists()).toBe(false)
      })

      it('hands focus back to the segment that opened the peek', async () => {
        const { wrapper } = await mountDock([terminal(), second])
        const next = wrapper.get('[data-testid="dock-status-next-toggle"]')
        await next.trigger('click')

        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
        await flushPromises()

        expect(document.activeElement).toBe(next.element)
      })
    })

    it('moves focus to the key that waits with Cmd and a full stop, and to the capsule when nothing waits', async () => {
      const { wrapper, terminals } = await mountDock([terminal({ kind: 'CHAT', awaitingPermission: true })])

      document.dispatchEvent(new KeyboardEvent('keydown', { key: '.', metaKey: true }))
      expect(document.activeElement?.getAttribute('data-testid')).toBe('dock-status-key')

      terminals.terminals = [terminal({ kind: 'CHAT', awaitingPermission: false })]
      await flushPromises()
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '.', metaKey: true }))
      expect(document.activeElement?.getAttribute('data-testid')).toBe('terminal-dock-toggle')
      wrapper.unmount()
    })

    it('counts the running timers on the running segment', async () => {
      const { wrapper } = await mountDock([], [running(), running({ id: 'time-2' as TimeEntryId })])
      expect(wrapper.get('[data-testid="running-dock-toggle"]').text()).toContain('2 in progress')
    })

    it('shows no elapsed clock on the running segment', async () => {
      const { wrapper } = await mountDock([], [running()])
      expect(wrapper.get('[data-testid="running-dock-toggle"]').text()).toBe('1 in progress')
    })

    it('hides the sessions segment while the terminal pane is already open', async () => {
      routeName.value = 'console'
      const { wrapper, console } = await mountDock([terminal()], [running()])
      console.selectedTaskId = TASK
      console.paneFocus = 'terminal'
      await flushPromises()
      expect(wrapper.find('[data-testid="terminal-dock-toggle"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="running-dock-toggle"]').exists()).toBe(true)
    })
  })

  describe('one panel at a time', () => {
    it('steps the status of a task aside while its chat is full-size, keeps the others and minimizes a floating terminal', async () => {
      routeName.value = 'console'
      const { wrapper, console, terminals } = await mountDock(
        [terminal(), terminal({ id: 'term-2' as TerminalId, taskId: 't-2' as TaskId, taskCode: 'VG-2' })],
        [running()]
      )
      terminals.float('term-1' as TerminalId)

      console.selectedTaskId = TASK
      console.openChat()
      await flushPromises()

      expect(wrapper.get('[data-testid="dock-status-code"]').text()).toBe('VG-2')
      expect(wrapper.find('[data-testid="running-dock-toggle"]').exists()).toBe(true)
      expect(terminals.floatingId).toBeNull()
    })

    it('opens the peek of the status pressed and closes it on a second press', async () => {
      const { wrapper } = await mountDock([terminal()])
      const toggle = wrapper.get('[data-testid="terminal-dock-toggle"]')

      await toggle.trigger('click')
      expect(wrapper.findAll('[data-testid="thread-peek"]')).toHaveLength(1)
      expect(toggle.attributes('aria-expanded')).toBe('true')

      await toggle.trigger('click')
      expect(wrapper.find('[data-testid="thread-peek"]').exists()).toBe(false)
      expect(toggle.attributes('aria-expanded')).toBe('false')
    })

    it('hands focus back to the capsule when Escape closes the peek, and opens and closes at once from the keyboard', async () => {
      const { wrapper } = await mountDock([terminal()])
      const toggle = wrapper.get('[data-testid="terminal-dock-toggle"]')

      await toggle.trigger('click')
      expect(wrapper.get('transition-stub').attributes('css')).toBe('false')
      expect(wrapper.find('[data-testid="thread-peek"]').exists()).toBe(true)

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await flushPromises()

      expect(wrapper.find('[data-testid="thread-peek"]').exists()).toBe(false)
      expect(document.activeElement).toBe(toggle.element)
    })

    it('animates the peek when it is opened with a pointer', async () => {
      const { wrapper } = await mountDock([terminal()])

      await wrapper.get('[data-testid="terminal-dock-toggle"]').trigger('click', { detail: 1 })

      expect(wrapper.get('transition-stub').attributes('css')).toBe('true')
      expect(wrapper.get('transition-stub').attributes('name')).toBe('peek')
    })

    it('opens the list of every session from the chip of the next task, and from the peek', async () => {
      const { wrapper } = await mountDock([terminal()])

      await wrapper.get('[data-testid="terminal-dock-toggle"]').trigger('click')
      await wrapper.get('[data-testid="thread-peek-all"]').trigger('click')

      expect(wrapper.find('[data-testid="thread-peek"]').exists()).toBe(false)
      expect(wrapper.find('#dock-panel-sessions').exists()).toBe(true)
    })

    it('puts the peek down when a terminal floats above the bar', async () => {
      const { wrapper, terminals } = await mountDock([terminal()])
      await wrapper.get('[data-testid="terminal-dock-toggle"]').trigger('click')

      terminals.float(terminals.terminals[0]!.id)
      await flushPromises()

      expect(wrapper.find('[data-testid="thread-peek"]').exists()).toBe(false)
    })

    it('switches to the other panel rather than stacking a second one', async () => {
      const { wrapper } = await mountDock([terminal()], [running()])

      await wrapper.get('[data-testid="running-dock-toggle"]').trigger('click')
      expect(wrapper.find('#dock-panel-running').exists()).toBe(true)

      await openSessions(wrapper)
      expect(wrapper.findAll('[data-testid="dock-panel"]')).toHaveLength(1)
      expect(wrapper.find('#dock-panel-running').exists()).toBe(false)
      expect(wrapper.find('#dock-panel-sessions').exists()).toBe(true)
      expect(wrapper.get('[data-testid="running-dock-toggle"]').attributes('aria-expanded')).toBe('false')
    })

    it('closes the panel from its own close button', async () => {
      const { wrapper } = await mountDock([terminal()])
      await openSessions(wrapper)
      await wrapper.get('[data-testid="dock-panel-close"]').trigger('click')
      expect(wrapper.find('[data-testid="dock-panel"]').exists()).toBe(false)
    })

    it('closes the panel on Escape', async () => {
      const { wrapper } = await mountDock([terminal()])
      await openSessions(wrapper)
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await flushPromises()
      expect(wrapper.find('[data-testid="dock-panel"]').exists()).toBe(false)
    })

    it('closes the panel on a press anywhere outside the dock', async () => {
      const { wrapper } = await mountDock([terminal()])
      await openSessions(wrapper)
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      await flushPromises()
      expect(wrapper.find('[data-testid="dock-panel"]').exists()).toBe(false)
    })

    it('keeps the panel open on a press inside it', async () => {
      const { wrapper } = await mountDock([terminal()])
      await openSessions(wrapper)
      wrapper
        .get('[data-testid="dock-panel"]')
        .element.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      await flushPromises()
      expect(wrapper.find('[data-testid="dock-panel"]').exists()).toBe(true)
    })

    it('takes the sessions panel down when its last session ends', async () => {
      const { wrapper, terminals } = await mountDock([terminal()], [running()])
      await openSessions(wrapper)

      terminals.terminals = [terminal({ live: false })]
      await flushPromises()

      expect(wrapper.find('[data-testid="dock-panel"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="running-dock-toggle"]').exists()).toBe(true)
    })
  })

  describe.each([
    { segment: 'sessions', sessions: [terminal()], entries: [], panel: 'sessions' },
    { segment: 'sessions', sessions: [terminal({ taskId: null })], entries: [], panel: 'sessions off a task' },
    { segment: 'running', sessions: [], entries: [running()], panel: 'running' }
  ])('an entry of the $panel panel', ({ segment, sessions, entries }) => {
    it('names its company and project and shows the mark of each', async () => {
      const { wrapper } = await mountDock(sessions, entries)

      if (segment === 'sessions') await openSessions(wrapper)
      else await wrapper.get('[data-testid="running-dock-toggle"]').trigger('click')

      expect(wrapper.get('[data-testid="dock-entry-identity"]').text()).toMatch(/^Acme\s*\/\s*Vega Platform$/)
      expect(wrapper.get('[data-testid="company-mark-image"] img').attributes('src')).toContain('c-1')
      expect(wrapper.find('[data-testid="dock-entry-marks"] [data-testid="project-mark-glyph"]').exists()).toBe(true)
    })
  })

  describe('the sessions panel', () => {
    it("draws each session's provider as a watermark that takes no press", async () => {
      const { wrapper } = await mountDock([
        terminal(),
        terminal({ id: 'term-2' as TerminalId, provider: 'CODEX', kind: 'CHAT' })
      ])

      await openSessions(wrapper)

      const watermarks = wrapper.findAll('[data-testid="session-watermark"]')
      expect(watermarks.map((mark) => mark.attributes('data-provider'))).toEqual(['CLAUDE', 'CODEX'])
      expect(watermarks.every((mark) => mark.classes().includes('pointer-events-none'))).toBe(true)
    })

    it('draws no watermark on the running panel, whose entries have no provider', async () => {
      const { wrapper } = await mountDock([], [running()])

      await wrapper.get('[data-testid="running-dock-toggle"]').trigger('click')

      expect(wrapper.find('[data-testid="session-watermark"]').exists()).toBe(false)
    })

    it('opens a terminal session in a floating panel and closes the list', async () => {
      const { wrapper, console } = await mountDock([terminal()])

      await openSessions(wrapper)
      await wrapper.get('[data-testid="terminal-dock-jump"]').trigger('click')
      await flushPromises()

      expect(wrapper.find('[data-testid="terminal-float"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="dock-panel"]').exists()).toBe(false)
      expect(console.paneFocus).not.toBe('terminal')
      expect(push).not.toHaveBeenCalled()
    })

    it('shows a chat session full-size, not in a floating panel', async () => {
      const { wrapper, console } = await mountDock([terminal({ kind: 'CHAT' })])

      await openSessions(wrapper)
      await wrapper.get('[data-testid="terminal-dock-jump"]').trigger('click')
      await flushPromises()

      expect(wrapper.find('[data-testid="terminal-float"]').exists()).toBe(false)
      expect(console.paneFocus).toBe('chat')
      expect(push).toHaveBeenCalledWith({ name: 'console' })
    })

    it('stops a terminal from its row', async () => {
      const { wrapper } = await mountDock([terminal()])

      await openSessions(wrapper)
      await wrapper.get('[data-testid="terminal-dock-stop"]').trigger('click')
      await flushPromises()

      expect(terminalApi.closeTerminal).toHaveBeenCalledWith('term-1')
    })

    it('offers Approve while a live session waits for approval and drops it once cleared', async () => {
      const { wrapper, terminals } = await mountDock([terminal({ kind: 'CHAT', awaitingPermission: true })])

      expect(wrapper.find('[data-testid="dock-status-state"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="dock-status-key"]').text()).toBe('Approve')

      terminals.terminals = [terminal({ kind: 'CHAT', awaitingPermission: false })]
      await flushPromises()
      expect(wrapper.get('[data-testid="dock-status-state"]').text()).toBe('Working')
      expect(wrapper.find('[data-testid="dock-status-key"]').exists()).toBe(false)
    })

    it('marks the stop button busy while closing and avoids duplicate stop requests', async () => {
      let finishClose: (() => void) | null = null
      terminalApi.closeTerminal.mockImplementationOnce(
        () => new Promise<void>((resolve) => (finishClose = resolve))
      )
      const { wrapper } = await mountDock([
        terminal(),
        terminal({ id: 'term-2' as TerminalId, taskTitle: 'Retry policy' })
      ])

      await openSessions(wrapper)
      const stopButton = wrapper.findAll('[data-testid="terminal-dock-stop"]')[0]!
      await stopButton.trigger('click')
      await flushPromises()

      expect(stopButton.attributes('aria-busy')).toBe('true')
      expect(stopButton.attributes('disabled')).toBeDefined()

      await stopButton.trigger('click')
      expect(terminalApi.closeTerminal).toHaveBeenCalledTimes(1)

      finishClose!()
      await flushPromises()

      expect(wrapper.findAll('[data-testid="terminal-dock-row"]')).toHaveLength(1)
    })

    it('logs the latest commit for a session against its task alone', async () => {
      recordLatestCommit.mockResolvedValue({ comment: 'Wire up the button' })
      const { wrapper } = await mountDock([terminal()])

      await openSessions(wrapper)
      await wrapper.get('[data-testid="terminal-dock-log-commit"]').trigger('click')
      await flushPromises()

      expect(recordLatestCommit).toHaveBeenCalledWith(TASK, null)
      expect(useToastStore().toasts[0]?.message).toBe('Logged “Wire up the button”.')
    })

    it('says why nothing was logged when there is no commit to read', async () => {
      recordLatestCommit.mockRejectedValue(new Error('there is no commit yet'))
      const { wrapper } = await mountDock([terminal()])

      await openSessions(wrapper)
      await wrapper.get('[data-testid="terminal-dock-log-commit"]').trigger('click')
      await flushPromises()

      const toast = useToastStore().toasts[0]
      expect(toast?.kind).toBe('error')
      expect(toast?.message).toBe('there is no commit yet')
    })
  })

  describe('the floating terminal', () => {
    async function floatTerminal(open: Terminal[] = [terminal()]) {
      const mounted = await mountDock(open)
      await openSessions(mounted.wrapper)
      await mounted.wrapper.get('[data-testid="terminal-dock-jump"]').trigger('click')
      await flushPromises()
      return mounted
    }

    it('minimizes from its minimize button, which is not a close, and leaves the session live', async () => {
      const { wrapper, terminals } = await floatTerminal()

      expect(wrapper.find('[data-testid="terminal-float-close"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="terminal-float-minimize"]').attributes('aria-label')).toBe('Minimize')
      await wrapper.get('[data-testid="terminal-float-minimize"]').trigger('click')

      expect(wrapper.find('[data-testid="terminal-float"]').exists()).toBe(false)
      expect(terminals.terminals[0]?.live).toBe(true)
    })

    it('stays open on Escape and on a press outside the dock', async () => {
      const { wrapper } = await floatTerminal()

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      await flushPromises()

      expect(wrapper.find('[data-testid="terminal-float"]').exists()).toBe(true)
    })

    it('is where a session opens by default, wherever it is asked for', async () => {
      const { wrapper, console, terminals } = await mountDock([terminal()])
      const open = effectScope().run(() => useOpenSession())!

      open(terminals.terminals[0]!)
      await flushPromises()

      expect(wrapper.find('[data-testid="terminal-float"]').exists()).toBe(true)
      expect(console.paneFocus).not.toBe('terminal')
      expect(push).not.toHaveBeenCalled()
    })

    it('opens the task from Open task', async () => {
      const { wrapper } = await floatTerminal()

      await wrapper.get('[data-testid="terminal-float-task"]').trigger('click')

      expect(push).toHaveBeenCalledWith(`/task/${TASK}`)
      expect(wrapper.find('[data-testid="terminal-float"]').exists()).toBe(false)
    })

    it('goes away when its session is stopped', async () => {
      const { wrapper, terminals } = await floatTerminal()

      terminals.terminals = []
      await flushPromises()

      expect(wrapper.find('[data-testid="terminal-float"]').exists()).toBe(false)
    })

    it('is replaced by the list when the sessions segment is pressed', async () => {
      const { wrapper } = await floatTerminal()

      await openSessions(wrapper)

      expect(wrapper.find('[data-testid="terminal-float"]').exists()).toBe(false)
      expect(wrapper.find('#dock-panel-sessions').exists()).toBe(true)
    })
  })

  describe('the running panel', () => {
    it('jumps to the task and closes', async () => {
      const { wrapper } = await mountDock([], [running()])

      await wrapper.get('[data-testid="running-dock-toggle"]').trigger('click')
      await wrapper.get('[data-testid="running-dock-jump"]').trigger('click')
      await flushPromises()

      expect(push).toHaveBeenCalledWith(`/task/${TASK}`)
      expect(wrapper.find('[data-testid="dock-panel"]').exists()).toBe(false)
    })

    it('stops a timer from its row', async () => {
      stopTimeEntry.mockResolvedValue(running({ stoppedAt: '2026-09-10T11:00:00Z' }))
      const { wrapper } = await mountDock([], [running()])

      await wrapper.get('[data-testid="running-dock-toggle"]').trigger('click')
      await wrapper.get('[data-testid="running-dock-stop"]').trigger('click')
      await flushPromises()

      expect(stopTimeEntry).toHaveBeenCalledWith(TASK)
      expect(wrapper.find('[data-testid="shell-dock"]').exists()).toBe(false)
    })

    it('keeps a timer row actionable when stopping fails', async () => {
      stopTimeEntry.mockRejectedValueOnce(new Error('Timer store busy'))
      const { wrapper } = await mountDock([], [running()])

      await wrapper.get('[data-testid="running-dock-toggle"]').trigger('click')
      const stopButton = wrapper.get('[data-testid="running-dock-stop"]')
      await stopButton.trigger('click')
      await flushPromises()

      expect(stopButton.attributes('aria-busy')).toBe('false')
      expect(stopButton.attributes('disabled')).toBeUndefined()
      expect(wrapper.find('[data-testid="running-dock-row"]').exists()).toBe(true)
      expect(useToastStore().toasts[0]?.message).toBe('Timer store busy')
    })
  })
})
