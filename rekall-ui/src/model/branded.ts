type Brand<T, B extends string> = T & { readonly __brand: B }

export type CompanyId = Brand<string, 'CompanyId'>
export type ProjectId = Brand<string, 'ProjectId'>
export type TaskId = Brand<string, 'TaskId'>
export type TaskStepId = Brand<string, 'TaskStepId'>
export type StepLinkId = Brand<string, 'StepLinkId'>
export type StepVisitId = Brand<string, 'StepVisitId'>
export type DocumentId = Brand<string, 'DocumentId'>
export type WrapupId = Brand<string, 'WrapupId'>
export type WrapupVersionId = Brand<string, 'WrapupVersionId'>
export type TimeEntryId = Brand<string, 'TimeEntryId'>
export type TerminalId = Brand<string, 'TerminalId'>
export type TagId = Brand<string, 'TagId'>
export type DiagramId = Brand<string, 'DiagramId'>
export type WalkthroughNoteId = Brand<string, 'WalkthroughNoteId'>
export type ProjectSectionId = Brand<string, 'ProjectSectionId'>
export type SectionContextId = Brand<string, 'SectionContextId'>
export type ProjectComponentId = Brand<string, 'ProjectComponentId'>
export type ProjectExportId = Brand<string, 'ProjectExportId'>
export type ConnectionId = Brand<string, 'ConnectionId'>
export type ProjectConnectionId = Brand<string, 'ProjectConnectionId'>
export type AdvisoryId = Brand<string, 'AdvisoryId'>
export type ExposureId = Brand<string, 'ExposureId'>
export type DependencyId = Brand<string, 'DependencyId'>
export type DeploymentGraphId = Brand<string, 'DeploymentGraphId'>
export type GraphStepId = Brand<string, 'GraphStepId'>
export type DoneCheckId = Brand<string, 'DoneCheckId'>
export type CheckResultId = Brand<string, 'CheckResultId'>
export type FeedbackId = Brand<string, 'FeedbackId'>
export type DecisionId = Brand<string, 'DecisionId'>
export type KnowledgeEntryId = Brand<string, 'KnowledgeEntryId'>
export type KnowledgeVersionId = Brand<string, 'KnowledgeVersionId'>
export type KnowledgeChangeId = Brand<string, 'KnowledgeChangeId'>
export type KnowledgeRunId = Brand<string, 'KnowledgeRunId'>
export type PrincipleSetId = Brand<string, 'PrincipleSetId'>
export type PrincipleTopicId = Brand<string, 'PrincipleTopicId'>
export type PrincipleId = Brand<string, 'PrincipleId'>

export const asCompanyId = (value: string): CompanyId => value as CompanyId
export const asProjectId = (value: string): ProjectId => value as ProjectId
export const asTaskId = (value: string): TaskId => value as TaskId
export const asTaskStepId = (value: string): TaskStepId => value as TaskStepId
export const asStepLinkId = (value: string): StepLinkId => value as StepLinkId
export const asStepVisitId = (value: string): StepVisitId => value as StepVisitId
export const asDocumentId = (value: string): DocumentId => value as DocumentId
export const asWrapupId = (value: string): WrapupId => value as WrapupId
export const asWrapupVersionId = (value: string): WrapupVersionId => value as WrapupVersionId
export const asTimeEntryId = (value: string): TimeEntryId => value as TimeEntryId
export const asTerminalId = (value: string): TerminalId => value as TerminalId
export const asTagId = (value: string): TagId => value as TagId
export const asDiagramId = (value: string): DiagramId => value as DiagramId
export const asWalkthroughNoteId = (value: string): WalkthroughNoteId => value as WalkthroughNoteId
export const asProjectSectionId = (value: string): ProjectSectionId => value as ProjectSectionId
export const asSectionContextId = (value: string): SectionContextId => value as SectionContextId
export const asProjectExportId = (value: string): ProjectExportId => value as ProjectExportId
export const asProjectComponentId = (value: string): ProjectComponentId => value as ProjectComponentId
export const asConnectionId = (value: string): ConnectionId => value as ConnectionId
export const asProjectConnectionId = (value: string): ProjectConnectionId => value as ProjectConnectionId
export const asAdvisoryId = (value: string): AdvisoryId => value as AdvisoryId
export const asExposureId = (value: string): ExposureId => value as ExposureId
export const asDependencyId = (value: string): DependencyId => value as DependencyId
export const asDeploymentGraphId = (value: string): DeploymentGraphId => value as DeploymentGraphId
export const asGraphStepId = (value: string): GraphStepId => value as GraphStepId
export const asDoneCheckId = (value: string): DoneCheckId => value as DoneCheckId
export const asCheckResultId = (value: string): CheckResultId => value as CheckResultId
export const asFeedbackId = (value: string): FeedbackId => value as FeedbackId
export const asDecisionId = (value: string): DecisionId => value as DecisionId
export const asKnowledgeEntryId = (value: string): KnowledgeEntryId => value as KnowledgeEntryId
export const asKnowledgeVersionId = (value: string): KnowledgeVersionId => value as KnowledgeVersionId
export const asKnowledgeChangeId = (value: string): KnowledgeChangeId => value as KnowledgeChangeId
export const asKnowledgeRunId = (value: string): KnowledgeRunId => value as KnowledgeRunId
export const asPrincipleSetId = (value: string): PrincipleSetId => value as PrincipleSetId
export const asPrincipleTopicId = (value: string): PrincipleTopicId => value as PrincipleTopicId
export const asPrincipleId = (value: string): PrincipleId => value as PrincipleId
