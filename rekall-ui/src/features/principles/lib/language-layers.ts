import type { PrincipleLanguage } from '@/features/principles/model/principles'
import { kindOf } from '@/features/principles/lib/principle-library'
import { ANY_LANGUAGE, type MapLayer } from '@/features/principles/lib/principle-map'

export function languageLayers(language: PrincipleLanguage, focusedId: string | null): MapLayer[] {
  const { id, name, principles, general } = language.language
  const frameworks = [...language.frameworks].sort(
    (first, second) => Number(second.id === focusedId) - Number(first.id === focusedId)
  )
  return [
    { id, name, principles, kind: kindOf(language.language), group: general ? ANY_LANGUAGE : 'Language', closesGroup: true },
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
