import { defineStore } from 'pinia'
import { createConsoleState } from './console/console-state'
import { useContextFills } from '../features/context-fill/store/contextFill.slice'
import { useCommitReferences } from '../features/commits/store/useCommitReferences'
import { useCompanyWrites } from '../features/catalog/store/useCompanyWrites'
import { useTaskDecisions } from '../features/decisions/store/decisions.slice'
import { useFeedbackThread } from '../features/feedback/store/feedback.slice'
import { useProjectExports } from '../features/export/store/exports.slice'
import { useGraphAttach } from '../features/graph/store/useGraphAttach'
import { useConsoleNavigation } from './console/useConsoleNavigation'
import { useConsoleRefreshes } from './console/useConsoleRefreshes'
import { useConsoleView } from './console/useConsoleView'
import { useConfluenceImport } from '../features/connection/store/useConfluenceImport'
import { useJiraImport } from '../features/connection/store/useJiraImport'
import { useNoteWrites } from '../features/notes/store/useNoteWrites'
import { useProjectWrites } from '../features/catalog/store/useProjectWrites'
import { useSelectedTask } from './console/useSelectedTask'
import { useSkillAssignments } from '../features/skills/store/useSkillAssignments'
import { useStepFlowWrites } from '../features/flow/store/useStepFlowWrites'
import { useStepRows, useStepWrites } from '../features/steps/store/useStepWrites'
import { useTagWrites } from '../features/tags/store/useTagWrites'
import { useTaskWrites } from '../features/catalog/store/useTaskWrites'
import { useTimers } from '../features/time/store/useTimers'
import { useVulnerabilityFix } from '../features/vulnerability/store/useVulnerabilityFix'
import { useWrapupWrites } from '../features/wrapup/store/useWrapupWrites'

export type { SaveState } from './console/console-state'

/**
 * The console's one store: every row the console shows and where the reader is in them. Each
 * concern lives in its own slice under `console/`, built over the shared state; this wires them
 * and states the public surface.
 */
export const useConsoleStore = defineStore('console', () => {
  const state = createConsoleState()
  const stepRows = useStepRows(state)
  const refreshes = useConsoleRefreshes(state, stepRows)
  const view = useConsoleView(state)
  const selected = useSelectedTask(state)
  const navigation = useConsoleNavigation(state, view, selected)
  const timers = useTimers(state, refreshes)
  const companies = useCompanyWrites(state, navigation, refreshes)
  const projects = useProjectWrites(state, navigation, refreshes)
  const tasks = useTaskWrites(state, navigation, refreshes, timers)
  const tags = useTagWrites(state, refreshes)
  const notes = useNoteWrites(state, selected, refreshes, timers)
  const steps = useStepWrites(state, timers, stepRows)
  const stepFlow = useStepFlowWrites(steps)
  const graphAttach = useGraphAttach(state, steps)
  const wrapups = useWrapupWrites(state, refreshes, timers)
  const feedback = useFeedbackThread(state, refreshes)
  const decisions = useTaskDecisions(state)
  const projectExports = useProjectExports()
  const contextFills = useContextFills(state)
  const commitReferences = useCommitReferences(state)
  const skills = useSkillAssignments(state)
  const jiraImport = useJiraImport(state, refreshes)
  const confluenceImport = useConfluenceImport(refreshes)
  const vulnerabilityFix = useVulnerabilityFix(state, refreshes)

  return {
    ...state,
    scopedProjects: view.scopedProjects,
    scopedCompany: view.scopedCompany,
    scopedProject: view.scopedProject,
    scopePath: view.scopePath,
    scopeAnchor: view.scopeAnchor,
    scopedTasks: view.scopedTasks,
    visibleTasks: view.visibleTasks,
    ...selected,
    ...navigation,
    load: refreshes.load,
    refreshEverything: refreshes.refreshEverything,
    refreshProjects: refreshes.refreshProjects,
    refreshTags: refreshes.refreshTags,
    refreshTasks: refreshes.refreshTasks,
    reconcileSteps: stepRows.reconcileSteps,
    refreshCommitReferences: refreshes.refreshCommitReferences,
    runningEntries: timers.runningEntries,
    rereadTimerStoppedByAccept: timers.rereadTimerStoppedByAccept,
    startTimer: timers.startTimer,
    pauseTimer: timers.pauseTimer,
    editTimer: timers.editTimer,
    deleteTimer: timers.deleteTimer,
    ...companies,
    ...projects,
    ...tasks,
    ...tags,
    ...notes,
    ...steps,
    ...stepFlow,
    ...graphAttach,
    ...wrapups,
    ...feedback,
    ...projectExports,
    ...decisions,
    ...contextFills,
    ...commitReferences,
    ...skills,
    ...jiraImport,
    ...confluenceImport,
    ...vulnerabilityFix
  }
})
