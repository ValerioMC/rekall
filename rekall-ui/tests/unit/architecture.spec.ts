import { readdirSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * The structure of the console, as docs/DESIGN.md §3 states it. The two known lists are frozen:
 * a new violation fails, and so does an entry that no longer happens.
 */
const SOURCE = join(__dirname, '../../src')

type FeaturePair = `${string}/${string}`

interface ConsoleImport {
  readonly from: string
  readonly to: string
}

interface FeaturePlace {
  readonly feature: string
  readonly layer: string
}

const KNOWN_SHARED_FILES: readonly string[] = [
  'common/config/markdown-editor.ts',
  'common/live-preview/mermaid-widget.ts',
  'common/markdown/connection-completion.ts',
  'common/markdown/reference-completion-icon.ts',
  'common/shell/history-place.ts',
  'components/ui/AppMarkdownEditor.vue',
  'components/ui/CompanyMark.vue',
  'components/ui/PathPicker.vue',
  'components/ui/ProjectMark.vue',
  'components/ui/path-picker/PathPickerRow.vue',
  'components/ui/path-picker/picker-mode.ts'
]

const KNOWN_MUTUAL_PAIRS: readonly FeaturePair[] = [
  'catalog/claude',
  'catalog/connection',
  'catalog/diagram',
  'catalog/graph',
  'catalog/project',
  'catalog/steps',
  'catalog/tags',
  'catalog/task',
  'catalog/time',
  'chat/claude',
  'chat/thread',
  'check/project',
  'check/steps',
  'claude/knowledge',
  'claude/queue',
  'claude/steps',
  'claude/vulnerability',
  'commits/steps',
  'connection/project',
  'export/project',
  'feedback/steps',
  'flow/steps',
  'knowledge/project',
  'knowledge/review',
  'project/settings',
  'project/steps',
  'review/steps',
  'review/task',
  'settings/voice'
]

const PURE_LAYERS: readonly string[] = ['model', 'lib', 'api']
const STATEFUL_LAYERS: readonly string[] = ['store', 'composables', 'components']
const LAYERS_ABOVE_MODEL: readonly string[] = ['lib', 'api']
const SHARED_FOLDERS: readonly string[] = ['common/', 'components/ui/', 'model/']

const STATIC_IMPORT = /^\s*(?:import|export)\s+(?:(?!type\b)([\w$*\s{},]+?)\s+from\s+)?['"]([^'"]+)['"]/gm
const DYNAMIC_IMPORT = /\bimport\(\s*['"]([^'"]+)['"]/g

function importsOnlyTypes(clause: string): boolean {
  const named = /^\{([^}]*)\}$/.exec(clause.trim())?.[1]
  if (named === undefined) return false
  const items = named.split(',').map((item) => item.trim()).filter((item) => item !== '')
  return items.every((item) => item.startsWith('type '))
}

function specifiersOf(code: string): string[] {
  const fixed = [...code.matchAll(STATIC_IMPORT)]
    .filter(([, clause]) => clause === undefined || !importsOnlyTypes(clause))
    .map(([, , specifier]) => specifier ?? '')
  const dynamic = [...code.matchAll(DYNAMIC_IMPORT)].map(([, specifier]) => specifier ?? '')
  return [...fixed, ...dynamic]
}

function resolvedInSource(file: string, specifier: string): string | null {
  if (specifier.startsWith('@/')) return specifier.slice(2)
  if (specifier.startsWith('.')) return posix.join(posix.dirname(file), specifier)
  return null
}

function consoleImports(): ConsoleImport[] {
  return readdirSync(SOURCE, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(ts|vue)$/.test(file))
    .flatMap((file) =>
      specifiersOf(readFileSync(join(SOURCE, file), 'utf8'))
        .map((specifier) => resolvedInSource(file, specifier))
        .filter((target) => target !== null)
        .map((target) => ({ from: file, to: target }))
    )
}

function featurePlaceOf(path: string): FeaturePlace | null {
  const [root, feature, layer] = path.split('/')
  return root === 'features' && feature ? { feature, layer: layer ?? '' } : null
}

function breaksPureCode({ from, to }: ConsoleImport): boolean {
  const importer = featurePlaceOf(from)
  const imported = featurePlaceOf(to)
  if (!importer || !imported || !PURE_LAYERS.includes(importer.layer)) return false
  if (STATEFUL_LAYERS.includes(imported.layer)) return true
  return importer.layer === 'model' && LAYERS_ABOVE_MODEL.includes(imported.layer)
}

function breaksSharedCode({ from, to }: ConsoleImport): boolean {
  const imported = featurePlaceOf(to)
  return SHARED_FOLDERS.some((folder) => from.startsWith(folder)) && imported !== null && imported.layer !== 'model'
}

function crossedFeatures({ from, to }: ConsoleImport): readonly [string, string] | null {
  const importer = featurePlaceOf(from)
  const imported = featurePlaceOf(to)
  if (!importer || !imported || imported.layer === 'model' || importer.feature === imported.feature) return null
  return [importer.feature, imported.feature]
}

function pairOf(features: readonly [string, string]): FeaturePair {
  const [first, second] = [...features].sort()
  return `${first}/${second}`
}

function importsByMutualPair(imports: readonly ConsoleImport[]): Map<FeaturePair, ConsoleImport[]> {
  const directions = new Set(imports.map((found) => crossedFeatures(found)?.join('>')))
  const mutual = new Map<FeaturePair, ConsoleImport[]>()
  for (const found of imports) {
    const features = crossedFeatures(found)
    if (!features || !directions.has([...features].reverse().join('>'))) continue
    const pair = pairOf(features)
    mutual.set(pair, [...(mutual.get(pair) ?? []), found])
  }
  return mutual
}

function shown({ from, to }: ConsoleImport): string {
  return `${from} -> ${to}`
}

describe('console architecture', () => {
  const imports = consoleImports()

  it('keeps model, lib and api free of stores, composables and components, and model free of lib and api', () => {
    expect(imports.filter(breaksPureCode).map(shown)).toEqual([])
  })

  it('lets shared code import only the model of a feature', () => {
    const broken = imports.filter(breaksSharedCode)
    const files = new Set(broken.map(({ from }) => from))

    expect({
      unlisted: broken.filter(({ from }) => !KNOWN_SHARED_FILES.includes(from)).map(shown),
      noLongerHappens: KNOWN_SHARED_FILES.filter((file) => !files.has(file))
    }).toEqual({ unlisted: [], noLongerHappens: [] })
  })

  it('allows no new pair of features that import each other', () => {
    const mutual = importsByMutualPair(imports)
    const unlisted = [...mutual].filter(([pair]) => !KNOWN_MUTUAL_PAIRS.includes(pair))

    expect({
      unlisted: unlisted.map(([pair, found]) => ({ pair, imports: found.map(shown) })),
      noLongerHappens: KNOWN_MUTUAL_PAIRS.filter((pair) => !mutual.has(pair))
    }).toEqual({ unlisted: [], noLongerHappens: [] })
  })
})
