import { computed } from 'vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useOpenSession } from '@/features/claude/composables/useOpenSession'
import { launchChoices } from '@/common/config/session-launch'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useKnowledgeCoverageStore } from '@/features/knowledge/store/coverage.store'
import { useProjectComponentsStore } from '@/features/project/store/projectComponents.store'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import { useToastStore } from '@/stores/toast.store'
import type { Project } from '@/features/catalog/model/catalog'
import type { Terminal } from '@/features/claude/model/terminal'

export const NO_FOLDER = "Set this project's folder in Settings to open a session from it"

/** The sessions opened on a project's knowledge: scanning its tasks, restructuring, autoconfiguring, scanning its folder and generating its blueprint. */
export function useKnowledgeSessions(project: () => Project) {
  const sections = useProjectSectionsStore()
  const components = useProjectComponentsStore()
  const coverage = useKnowledgeCoverageStore()
  const terminals = useTerminalStore()
  const toast = useToastStore()
  const openSession = useOpenSession()
  const { run, isRunning: launching } = useAsyncAction()

  const refusal = computed(() => (project().repoFolder ? null : NO_FOLDER))
  const scanSession = computed(() => coverage.scanSessionOf(project().id))

  async function launch(open: () => Promise<Terminal>, announcement: string): Promise<Terminal | null> {
    if (launching.value) return null
    const opened = await run(open)
    if (opened) toast.notify(announcement)
    return opened
  }

  async function launchShown(open: () => Promise<Terminal>, announcement: string): Promise<void> {
    const opened = await launch(open, announcement)
    if (opened) openSession(opened)
  }

  function scanTasks(): Promise<void> {
    return launchShown(() => coverage.scan(project().id), `A session is reading the worked tasks of ${project().title}.`)
  }

  function restructure(): Promise<void> {
    return launchShown(() => sections.consolidate(project().id), `A session is working out how to restructure the knowledge of ${project().title}.`)
  }

  function autoconfigure(): Promise<void> {
    const waits = project().reviewSessionWrites ? ' The pages it writes wait for your review.' : ''
    return launchShown(() => sections.autoconfigure(project().id), `A session is learning how ${project().title} takes a contribution.${waits}`)
  }

  function scanFolder(): Promise<void> {
    const work = project().reviewSessionWrites
      ? `reading ${project().title}. The components it writes wait for your review.`
      : `reading ${project().title} and writing its components.`
    return launchShown(() => components.scan(project().id), `A session is ${work}`)
  }

  async function generateBlueprint(): Promise<void> {
    await launch(
      () => terminals.openForProject(project().id, { ...launchChoices(), mode: 'BLUEPRINT' }),
      `A session is writing the blueprint of ${project().title}. It waits for your review in Knowledge > Changes.`
    )
  }

  function showScanSession(): void {
    const session = scanSession.value
    if (session) openSession(session)
  }

  return { refusal, scanSession, launching, scanTasks, restructure, autoconfigure, scanFolder, generateBlueprint, showScanSession }
}
