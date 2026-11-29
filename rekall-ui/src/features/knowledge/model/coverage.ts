/** How far a project's executed tasks have been read into its knowledge base. */
export interface KnowledgeCoverage {
  readonly executed: number
  readonly covered: number
  /** Never read, or written up again since. */
  readonly due: number
}
