import type { PrincipleLanguage } from '@/features/principles/model/principles'
import type { MapLayer } from '@/features/principles/lib/principle-map'

export function languageLayers(language: PrincipleLanguage, focusedId: string | null): MapLayer[] {
  const { id, name, principles } = language.language
  const frameworks = [...language.frameworks].sort(
    (first, second) => Number(second.id === focusedId) - Number(first.id === focusedId)
  )
  return [
    { id, name, principles, kind: 'language', group: 'Language', closesGroup: true },
    ...frameworks.map((framework, index): MapLayer => ({
      id: framework.id,
      name: framework.name,
      principles: framework.principles,
      kind: 'framework',
      group: index === 0 ? `Frameworks of ${name}` : '',
      closesGroup: index === frameworks.length - 1
    }))
  ]
}
