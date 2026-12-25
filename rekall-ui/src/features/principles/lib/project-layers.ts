import { kindOf } from '@/features/principles/lib/principle-library'
import { ANY_LANGUAGE, type MapLayer } from '@/features/principles/lib/principle-map'
import type {
  PrincipleGroup,
  PrincipleLanguage,
  PrincipleSet,
  PrincipleView
} from '@/features/principles/model/principles'

export const OWN_LAYER = 'own'

export function ownPrinciplesOf(groups: readonly PrincipleGroup[]): readonly PrincipleView[] {
  return groups.find((group) => group.origin.kind === 'PROJECT')?.principles ?? []
}

function heading(language: PrincipleSet, set: PrincipleSet, index: number, run: readonly PrincipleSet[]): string {
  if (set.general) return ANY_LANGUAGE
  if (set.id === language.id) return 'Language'
  if (run[0]?.id === language.id) {
    if (index > 1) return ''
    return run.length > 2 ? 'Frameworks' : 'Framework'
  }
  return index === 0 ? `Framework of ${language.name}` : ''
}

export function projectLayers(
  languages: readonly PrincipleLanguage[],
  groups: readonly PrincipleGroup[],
  projectTitle: string
): MapLayer[] {
  const given = new Map(groups.flatMap((group) => (group.origin.kind === 'SET' ? [[group.origin.id, group.principles]] : [])))
  const shared = languages.flatMap(({ language, frameworks }) => {
    const run = [language, ...frameworks].filter((set) => given.has(set.id))
    return run.map((set, index): MapLayer => {
      const framework = set.id !== language.id
      return {
        id: set.id,
        name: set.name,
        kind: kindOf(set),
        group: heading(language, set, index, run),
        closesGroup: framework && index === run.length - 1,
        principles: given.get(set.id) ?? [],
        ...(framework ? { over: language.id } : {}),
        silent: true
      }
    })
  })
  const own: MapLayer = {
    id: OWN_LAYER,
    name: `${projectTitle}’s own`,
    kind: 'own',
    group: 'This project',
    closesGroup: false,
    principles: ownPrinciplesOf(groups)
  }
  return [...shared, own]
}
