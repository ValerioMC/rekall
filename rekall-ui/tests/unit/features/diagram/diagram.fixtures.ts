import type { DiagramScenario, DiagramSummary } from '@/features/diagram/model/diagram'
import type { Project, Task } from '@/features/catalog/model/catalog'
import type { CompanyId, DiagramId, ProjectId, TaskId } from '@/model/branded'

/** Catalog and diagram records the diagram screen's tests share. */

export const VEGA = 'p-vega' as ProjectId
export const ORION = 'p-orion' as ProjectId
export const REPORT = 't-report' as TaskId

export function project(id: ProjectId, label: string, repoFolder: string | null = '/code/' + label): Project {
  return {
    id,
    label,
    taskKey: 'PR',
    title: label[0]!.toUpperCase() + label.slice(1),
    status: 'ACTIVE',
    icon: 'folder',
    iconImageVersion: null,
    description: null,
    blueprintMarkdown: null,
    repoFolder,
    autoCommit: false, mainBranch: null, pullRequestFlow: false, knowledgeProposals: true, reviewSessionWrites: false, autoApproveSteps: false, livePreview: false,
    companyId: 'c-acme' as CompanyId,
    companyName: 'acme',
    taskCount: 1,
    anchor: `project:${label}`,
    updatedAt: '2026-10-01T10:00:00Z'
  }
}

export function task(id: TaskId, label: string, projectId: ProjectId): Task {
  return {
    id,
    code: label,
    label,
    title: 'Report builder',
    status: 'IN_PROGRESS',
    description: null,
    projectId,
    projectLabel: 'vega',
    projectTitle: 'Vega',
    companyName: 'acme',
    projectRepoFolder: '/code/vega', projectLivePreview: false,
    documentCount: 0,
    stepCount: 0,
    stepsDone: 0,
    draftStepCount: 0,
    hasWrapup: false,
    reviewState: 'OPEN',
    reviewActive: false,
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
    anchor: `project:vega task:${label}`,
    updatedAt: '2026-10-01T10:00:00Z'
  }
}

export function summary(id: string, projectId: ProjectId, taskId: TaskId | null = null): DiagramSummary {
  return {
    id: id as DiagramId,
    projectId,
    taskId,
    title: `Diagram ${id}`,
    question: 'How does it work?',
    kinds: ['sequence', 'state'],
    walkthrough: false,
    commitHash: null,
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-01T10:00:00Z'
  }
}

export const SCENARIO: DiagramScenario = {
  situation: 'A shopper presses Place order on the checkout page',
  example: 'Order 42: two A-7 books',
  outcome: 'The order is stored and the shopper sees order 42'
}
