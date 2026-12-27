import { z } from 'zod'
import {
  asCompanyId,
  asConnectionId,
  asDocumentId,
  asProjectId,
  asStepLinkId,
  asStepVisitId,
  asTagId,
  asTaskId,
  asTaskStepId,
  asTimeEntryId,
  asWrapupId
} from '@/model/branded'
import { PROJECT_STATUSES } from '@/features/catalog/model/project-status'
import { TASK_KINDS } from '@/features/catalog/model/catalog'
import { TASK_STATUSES } from '@/features/catalog/model/task-status'
import { SESSION_PROVIDERS } from '@/features/claude/model/session-provider'
import { TASK_STEP_STATES } from '@/features/steps/model/task-step'

const companyId = z.string().uuid().transform(asCompanyId)
const projectId = z.string().uuid().transform(asProjectId)
const taskId = z.string().uuid().transform(asTaskId)
const taskStepId = z.string().uuid().transform(asTaskStepId)
const stepLinkId = z.string().uuid().transform(asStepLinkId)
const stepVisitId = z.string().uuid().transform(asStepVisitId)
const documentId = z.string().uuid().transform(asDocumentId)
const wrapupId = z.string().uuid().transform(asWrapupId)
const timeEntryId = z.string().uuid().transform(asTimeEntryId)
const tagId = z.string().uuid().transform(asTagId)

export const CompanySchema = z.object({
  id: companyId,
  name: z.string(),
  description: z.string().nullable(),
  logoImageVersion: z.string().nullable(),
  projectCount: z.number().int(),
  taskCount: z.number().int(),
  updatedAt: z.string()
})

export const TaskRefSchema = z.object({
  id: taskId,
  code: z.string(),
  title: z.string(),
  projectLabel: z.string(),
  projectTitle: z.string(),
  companyName: z.string(),
  anchor: z.string()
})

export const ProjectSchema = z.object({
  id: projectId,
  label: z.string(),
  taskKey: z.string(),
  title: z.string(),
  status: z.enum(PROJECT_STATUSES),
  icon: z.string(),
  iconImageVersion: z.string().nullable(),
  description: z.string().nullable(),
  blueprintMarkdown: z.string().nullable(),
  repoFolder: z.string().nullable(),
  autoCommit: z.boolean(),
  mainBranch: z.string().nullable(),
  pullRequestFlow: z.boolean(),
  knowledgeProposals: z.boolean(),
  reviewSessionWrites: z.boolean(),
  autoApproveSteps: z.boolean(),
  livePreview: z.boolean(),
  companyId,
  companyName: z.string(),
  taskCount: z.number().int(),
  anchor: z.string(),
  updatedAt: z.string()
})

export const TaskSchema = z.object({
  id: taskId,
  code: z.string(),
  label: z.string(),
  title: z.string(),
  status: z.enum(TASK_STATUSES),
  description: z.string().nullable(),
  projectId,
  projectLabel: z.string(),
  projectTitle: z.string(),
  companyName: z.string(),
  projectRepoFolder: z.string().nullable(),
  projectLivePreview: z.boolean(),
  documentCount: z.number().int(),
  stepCount: z.number().int(),
  stepsDone: z.number().int(),
  draftStepCount: z.number().int(),
  hasWrapup: z.boolean(),
  reviewState: z.enum(TASK_STEP_STATES),
  reviewActive: z.boolean(),
  claimedAt: z.string().nullable(),
  acceptedAt: z.string().nullable(),
  tagId: tagId.nullable(),
  tagName: z.string().nullable(),
  tagIcon: z.string().nullable(),
  tagColor: z.string().nullable(),
  graphLaidAt: z.string().nullable(),
  releaseSkipped: z.boolean(),
  kind: z.enum(TASK_KINDS),
  epicId: taskId.nullable(),
  quick: z.boolean(),
  autoAccepted: z.boolean(),
  dependsOn: z.array(taskId).default([]),
  trackerIssueKey: z.string().nullable(),
  trackerIssueUrl: z.string().nullable(),
  trackerSyncError: z.string().nullable(),
  trackerContentSynced: z.boolean(),
  pullRequestNumber: z.number().int().nullable(),
  pullRequestUrl: z.string().nullable(),
  pullRequestFailure: z.string().nullable(),
  pullRequestMergedAt: z.string().nullable(),
  anchor: z.string(),
  updatedAt: z.string()
})

export const TagSchema = z.object({
  id: tagId,
  name: z.string(),
  icon: z.string(),
  color: z.string(),
  updatedAt: z.string()
})

export const StepLinkSchema = z.object({
  id: stepLinkId,
  fromStepId: taskStepId,
  toStepId: taskStepId.nullable(),
  outcome: z.string(),
  position: z.number().int()
})

export const StepVisitSchema = z.object({
  id: stepVisitId,
  stepId: taskStepId,
  ordinal: z.number().int(),
  enteredAt: z.string(),
  leftAt: z.string().nullable(),
  outcome: z.string().nullable(),
  report: z.string().nullable()
})

export const TaskStepSchema = z.object({
  id: taskStepId,
  taskId,
  title: z.string(),
  guideMarkdown: z.string().nullable().default(null),
  bodyMarkdown: z.string().nullable(),
  state: z.enum(TASK_STEP_STATES),
  done: z.boolean(),
  runningAt: z.string().nullable(),
  claimedAt: z.string().nullable(),
  doneAt: z.string().nullable(),
  position: z.number().int(),
  flowX: z.number().int().nullable(),
  flowY: z.number().int().nullable(),
  maxVisits: z.number().int().nullable(),
  startsSession: z.boolean(),
  principles: z.array(z.string()).default([]),
  sessionProvider: z.enum(SESSION_PROVIDERS).nullable(),
  connectionId: z.string().uuid().transform(asConnectionId).nullable(),
  passes: z.array(z.object({ detailMarkdown: z.string().nullable(), sentBackAt: z.string() })),
  links: z.array(StepLinkSchema),
  visits: z.array(StepVisitSchema),
  createdAt: z.string(),
  updatedAt: z.string()
})

export const DocumentSchema = z.object({
  id: documentId,
  title: z.string(),
  kind: z.string(),
  bodyMarkdown: z.string(),
  taskId,
  contextMode: z.enum(['FULL', 'REFERENCE']),
  anchor: z.string(),
  updatedAt: z.string()
})

export const WrapupSchema = z.object({
  id: wrapupId,
  taskId,
  taskCode: z.string(),
  taskTitle: z.string(),
  projectLabel: z.string(),
  anchor: z.string(),
  bodyMarkdown: z.string(),
  writtenBy: z.enum(['CLAUDE', 'HAND']),
  createdAt: z.string(),
  updatedAt: z.string()
})

export const TimeEntrySchema = z.object({
  id: timeEntryId,
  taskId,
  taskCode: z.string(),
  taskTitle: z.string(),
  projectLabel: z.string(),
  anchor: z.string(),
  startedAt: z.string(),
  stoppedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string()
})

export const StepStreamEventSchema = z.object({
  taskId,
  steps: z.array(TaskStepSchema)
})

export const TaskReviewSchema = z.object({
  taskId,
  reviewState: z.enum(TASK_STEP_STATES),
  reviewActive: z.boolean(),
  claimedAt: z.string().nullable(),
  acceptedAt: z.string().nullable(),
  autoAccepted: z.boolean(),
  updatedAt: z.string().optional()
})

export const TaskReviewEventSchema = z.object({
  taskId,
  review: TaskReviewSchema
})

export const WrapupStreamEventSchema = z.object({
  taskId,
  wrapup: WrapupSchema.nullable(),
  deleted: z.boolean()
})

/** A note a session wrote onto a task (`note` SSE event); the console refetches the notes on it. */
export const NoteStreamEventSchema = z.object({
  taskId,
  documentId
})

/** What the project's folder is, git-wise: the repository strip on the project page reads this. */
export const ProjectRepositorySchema = z.object({
  folder: z.string().nullable(),
  exists: z.boolean(),
  repository: z.boolean(),
  branch: z.string().nullable(),
  userName: z.string().nullable(),
  userEmail: z.string().nullable(),
  autoCommit: z.boolean()
})

export const CompanyListSchema = z.array(CompanySchema)
export const ProjectListSchema = z.array(ProjectSchema)
export const TaskListSchema = z.array(TaskSchema)
export const TagListSchema = z.array(TagSchema)
export const TaskStepListSchema = z.array(TaskStepSchema)
export const DocumentListSchema = z.array(DocumentSchema)
export const WrapupListSchema = z.array(WrapupSchema)
export const TimeEntryListSchema = z.array(TimeEntrySchema)
