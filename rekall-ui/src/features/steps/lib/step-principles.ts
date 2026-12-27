import type { PrincipleGroup, PrincipleOrigin } from '@/features/principles/model/principles'

export interface NameOption {
  readonly value: string
  readonly name: string
  readonly nested: boolean
}

export interface SplitName {
  readonly language: string | null
  readonly name: string
}

type SetOrigin = Extract<PrincipleOrigin, { kind: 'SET' }>

export function nameOptions(groups: readonly PrincipleGroup[]): readonly NameOption[] {
  const sets = groups.map((group) => group.origin).filter((origin): origin is SetOrigin => origin.kind === 'SET' && !origin.general)
  const languages = new Set(sets.filter((set) => set.language === null).map((set) => set.name))
  return sets.map((set) => ({
    value: set.language === null ? set.name : `${set.language}/${set.name}`,
    name: set.name,
    nested: set.language !== null && languages.has(set.language)
  }))
}

export function splitName(value: string): SplitName {
  const slash = value.indexOf('/')
  return slash < 0 ? { language: null, name: value } : { language: value.slice(0, slash), name: value.slice(slash + 1) }
}

export function toggledNames(named: readonly string[], value: string, offered: readonly NameOption[]): readonly string[] {
  const next = named.includes(value) ? named.filter((name) => name !== value) : [...named, value]
  return offered.map((option) => option.value).filter((name) => next.includes(name))
}
