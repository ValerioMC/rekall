import type { ProjectComposition } from '@/features/catalog/lib/project-composition'

export interface CompositionSegment {
  readonly key: keyof ProjectComposition
  readonly label: string
  readonly color: string
}

export const COMPOSITION_SEGMENTS: readonly CompositionSegment[] = [
  { key: 'filed', label: 'filed', color: 'var(--color-filed)' },
  { key: 'review', label: 'to review', color: 'var(--color-accent)' },
  { key: 'active', label: 'in progress', color: 'var(--color-session)' },
  { key: 'todo', label: 'to do', color: 'var(--color-border-field)' }
]
