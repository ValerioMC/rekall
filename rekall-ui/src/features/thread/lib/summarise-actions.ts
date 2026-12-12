import { describeTool } from '@/features/chat/lib/describe-tool'
import type { ToolItem } from '@/features/chat/model/timeline'

type ActionKind = 'edited' | 'testRun' | 'command' | 'read' | 'search' | 'other'

const TEST_COMMAND = /\b(cargo (nextest|test)|pnpm\b.*\btest|npm (run )?test|yarn test|vitest|jest|pytest|go test|mvn test|gradle test)\b/

const NOUNS: Readonly<Record<ActionKind, readonly [string, string]>> = {
  edited: ['file edited', 'files edited'],
  testRun: ['test run', 'test runs'],
  command: ['command run', 'commands run'],
  read: ['file read', 'files read'],
  search: ['search', 'searches'],
  other: ['other action', 'other actions']
}

const ORDER: readonly ActionKind[] = ['edited', 'testRun', 'command', 'read', 'search', 'other']

/** The tool work in plain words, such as "4 files edited, 2 test runs". */
export function summariseActions(items: readonly ToolItem[]): string {
  const counts = countByKind(items)
  return ORDER.filter((kind) => counts[kind] > 0)
    .map((kind) => `${counts[kind]} ${counts[kind] === 1 ? NOUNS[kind][0] : NOUNS[kind][1]}`)
    .join(', ')
}

function countByKind(items: readonly ToolItem[]): Record<ActionKind, number> {
  const counts: Record<ActionKind, number> = { edited: 0, testRun: 0, command: 0, read: 0, search: 0, other: 0 }
  items.filter((item) => !isEdit(item)).forEach((item) => (counts[kindOf(item)] += 1))
  counts.edited = editedFiles(items).size
  return counts
}

function isEdit(item: ToolItem): boolean {
  return kindOf(item) === 'edited'
}

function kindOf(item: ToolItem): ActionKind {
  const { icon } = describeTool(item.input)
  if (icon === 'pencil' || icon === 'file-plus') return 'edited'
  if (icon === 'terminal') return item.input.tool === 'bash' && TEST_COMMAND.test(item.input.command) ? 'testRun' : 'command'
  if (icon === 'file') return 'read'
  if (icon === 'search') return 'search'
  return 'other'
}

function editedFiles(items: readonly ToolItem[]): Set<string> {
  const files = new Set<string>()
  items.filter(isEdit).forEach((item) => filesOf(item).forEach((path) => files.add(path)))
  return files
}

function filesOf(item: ToolItem): readonly string[] {
  const input = item.input
  if (input.tool === 'edit' || input.tool === 'write') return [input.filePath]
  if (input.tool === 'fileChanges') return input.changes.map((change) => change.path)
  return []
}
