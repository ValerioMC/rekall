import { computed, ref, type ComputedRef } from 'vue'
import type { SelectOption } from '@/components/ui/AppSelect.vue'
import { preferredEffort, preferredModel, setPreferredEffort, setPreferredModel } from '@/common/config/claude-launch'
import {
  antigravityPreferences,
  codexPreferences,
  setAntigravityModel,
  setCodexEffort,
  setCodexModel
} from '@/common/config/session-launch'
import { useAntigravityStore } from '@/features/antigravity/store/antigravity.store'
import {
  claudeCatalogEntry,
  claudeEffortOptions,
  claudeEffortSupport,
  claudeModelName,
  claudeModelOptions,
  offersClaudeEffort
} from '@/features/claude/lib/claude-model-choices'
import { listedModelOptions } from '@/features/claude/lib/session-model-choices'
import { CLAUDE_EFFORT_CHOICES } from '@/features/claude/model/claude'
import type { SessionProvider } from '@/features/claude/model/session-provider'
import { useClaudeModelsStore } from '@/features/claude/store/claudeModels.store'
import { codexEffortOptions, codexModelTakesEffort } from '@/features/codex/lib/codex-model-choices'
import { useCodexStore } from '@/features/codex/store/codex.store'

/** `levels` starts with the account default; `none` says in a sentence why no level can be chosen. */
export type LaunchEffortScale =
  | { readonly kind: 'levels'; readonly levels: readonly SelectOption[] }
  | { readonly kind: 'none'; readonly reason: string }

/** The model and effort a provider's next session starts with. Every choice is saved as the default. */
export interface LaunchModelChoice {
  readonly models: ComputedRef<readonly SelectOption[]>
  readonly model: ComputedRef<string>
  readonly modelName: ComputedRef<string>
  readonly effort: ComputedRef<string>
  readonly effortName: ComputedRef<string>
  readonly effortScale: ComputedRef<LaunchEffortScale>
  /** Why the list shown is not the provider's current one, null when it is. */
  readonly listProblem: ComputedRef<string | null>
  readonly reading: ComputedRef<boolean>
  chooseModel: (value: string) => void
  chooseEffort: (value: string) => void
  loadModels: () => Promise<void>
}

export function useLaunchModelChoices(): Readonly<Record<SessionProvider, LaunchModelChoice>> {
  return { CLAUDE: claudeChoice(), CODEX: codexChoice(), ANTIGRAVITY: antigravityChoice() }
}

function claudeChoice(): LaunchModelChoice {
  const catalog = useClaudeModelsStore()
  const model = computed(preferredModel)
  const effort = computed(preferredEffort)
  const modelName = computed(() => claudeModelName(catalog.models, model.value))
  const support = computed(() => claudeEffortSupport(claudeCatalogEntry(catalog.models, model.value)))
  const levels = computed(() => claudeEffortOptions(support.value, effort.value))

  function chooseModel(value: string): void {
    setPreferredModel(value)
    const chosen = claudeEffortSupport(claudeCatalogEntry(catalog.models, value))
    if (!offersClaudeEffort(chosen, preferredEffort())) setPreferredEffort('default')
  }

  function chooseEffort(value: string): void {
    const choice = CLAUDE_EFFORT_CHOICES.find((candidate) => candidate === value)
    if (choice) setPreferredEffort(choice)
  }

  return {
    models: computed(() => claudeModelOptions(catalog.models, model.value)),
    model,
    modelName,
    effort,
    effortName: computed(() => effortName(levels.value, effort.value)),
    effortScale: computed(() =>
      levels.value.length < 2 ? { kind: 'none', reason: `${modelName.value} takes no effort level.` } : { kind: 'levels', levels: levels.value }
    ),
    listProblem: computed(() => claudeListProblem(catalog.failed, catalog.models !== null)),
    reading: computed(() => catalog.reading),
    chooseModel,
    chooseEffort,
    loadModels: () => catalog.load()
  }
}

function claudeListProblem(failed: boolean, hasList: boolean): string | null {
  if (!failed) return null
  return hasList ? 'Couldn’t refresh Claude Code’s models. This is the last list it answered.' : 'Couldn’t read Claude Code’s models. These are the family names.'
}

function codexChoice(): LaunchModelChoice {
  const codex = useCodexStore()
  const listing = useListing(() => codex.loadModels())
  const model = computed(() => codexPreferences().model)
  const effort = computed(() => codexPreferences().effort)
  const models = computed(() => listedModelOptions(codex.models, model.value))
  const modelName = computed(() => optionLabel(models.value, model.value))
  const levels = computed(() => codexEffortOptions(codex.models, model.value, effort.value))

  function codexScale(): LaunchEffortScale {
    if (model.value === 'default') return { kind: 'none', reason: 'Choose a model to set its effort. The account default picks both.' }
    if (levels.value.length < 2) return { kind: 'none', reason: `${modelName.value} takes no effort level.` }
    return { kind: 'levels', levels: levels.value }
  }

  function chooseModel(value: string): void {
    setCodexModel(value)
    if (!codexModelTakesEffort(codex.models, value, codexPreferences().effort)) setCodexEffort('default')
  }

  return {
    models,
    model,
    modelName,
    effort,
    effortName: computed(() => (model.value === 'default' ? 'Default effort' : effortName(levels.value, effort.value))),
    effortScale: computed(codexScale),
    listProblem: computed(() => (listing.failed.value ? 'Couldn’t read Codex’s models. Your saved model stays selectable.' : null)),
    reading: computed(() => listing.reading.value),
    chooseModel,
    chooseEffort: setCodexEffort,
    loadModels: listing.load
  }
}

function antigravityChoice(): LaunchModelChoice {
  const antigravity = useAntigravityStore()
  const listing = useListing(() => antigravity.loadModels())
  const model = computed(() => antigravityPreferences().model)
  const models = computed(() => listedModelOptions(antigravity.models, model.value))

  return {
    models,
    model,
    modelName: computed(() => optionLabel(models.value, model.value)),
    effort: computed(() => 'default'),
    effortName: computed(() => 'No effort'),
    effortScale: computed(() => ({ kind: 'none', reason: 'Antigravity takes no effort level: its sessions start on the model alone.' })),
    listProblem: computed(() => (listing.failed.value ? 'Couldn’t read Antigravity’s models. Your saved model stays selectable.' : null)),
    reading: computed(() => listing.reading.value),
    chooseModel: setAntigravityModel,
    chooseEffort: () => {},
    loadModels: listing.load
  }
}

/** A read of a CLI's model list that records whether the last attempt failed. */
function useListing(read: () => Promise<void>) {
  const reading = ref(false)
  const failed = ref(false)

  async function load(): Promise<void> {
    reading.value = true
    try {
      await read()
      failed.value = false
    } catch {
      failed.value = true
    } finally {
      reading.value = false
    }
  }

  return { reading, failed, load }
}

function optionLabel(options: readonly SelectOption[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? value
}

function effortName(levels: readonly SelectOption[], effort: string): string {
  if (levels.length < 2) return 'No effort'
  if (effort === 'default') return 'Default effort'
  return `${optionLabel(levels, effort)} effort`
}
