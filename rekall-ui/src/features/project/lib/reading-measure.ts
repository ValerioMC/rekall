import type { TaskWidth } from '@/common/config/ui-preferences'

/** The longest line of a knowledge page for each page width, left of its margin column. */
export const READING_MEASURE: Readonly<Record<TaskWidth, string>> = {
  narrow: '60ch',
  standard: '68ch',
  wide: '76ch',
  full: 'none'
}
