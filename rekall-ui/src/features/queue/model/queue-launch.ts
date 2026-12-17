import { antigravityPreferences, codexPreferences, launchChoices } from '@/common/config/session-launch'
import type { SelectOption } from '@/components/ui/AppSelect.vue'
import type { AntigravityModel } from '@/features/antigravity/model/antigravity'
import {
  claudeCatalogEntry,
  claudeEffortOptions,
  claudeEffortSupport,
  claudeModelOptions,
  offersClaudeEffort
} from '@/features/claude/lib/claude-model-choices'
import { listedModelOptions } from '@/features/claude/lib/session-model-choices'
import {
  CLAUDE_EFFORT_CHOICES,
  claudeEffortLabel,
  claudeModelLabel,
  type ClaudeModel
} from '@/features/claude/model/claude'
import { SESSION_PROVIDER_LABEL, sessionViewLabel, type SessionProvider } from '@/features/claude/model/session-provider'
import type { Terminal } from '@/features/claude/model/terminal'
import { codexEffortLabel, type CodexModel } from '@/features/codex/model/codex'
import { codexEffortOptions, codexModelTakesEffort } from '@/features/codex/lib/codex-model-choices'
import type { QueueTaskRequest, RunQueueItem } from '@/features/queue/model/runQueue'
import type { TaskId, TerminalId } from '@/model/branded'

export interface QueueLaunchDraft {
  readonly provider: SessionProvider
  readonly model: string
  readonly effort: string
}

export const ACCOUNT_DEFAULT: SelectOption = { value: 'default', label: 'Account default' }

export interface QueueLaunchCatalogs {
  readonly CLAUDE: readonly ClaudeModel[] | null
  readonly CODEX: readonly CodexModel[]
  readonly ANTIGRAVITY: readonly AntigravityModel[]
}

export function queueLaunchDefaults(provider: SessionProvider): QueueLaunchDraft {
  const { model, effort } = launchChoices(provider)
  return { provider, model, effort }
}

export function queueModelOptions(
  draft: QueueLaunchDraft,
  catalogs: QueueLaunchCatalogs
): readonly SelectOption[] {
  if (draft.provider === 'CLAUDE') return claudeModelOptions(catalogs.CLAUDE, draft.model)
  return listedModelOptions(catalogs[draft.provider], draft.model)
}

export function queueEffortOptions(draft: QueueLaunchDraft, catalogs: QueueLaunchCatalogs): readonly SelectOption[] {
  if (draft.provider === 'CLAUDE') {
    const support = claudeEffortSupport(claudeCatalogEntry(catalogs.CLAUDE, draft.model))
    return claudeEffortOptions(support, 'default')
  }
  if (draft.provider === 'ANTIGRAVITY' || draft.model === 'default') return [ACCOUNT_DEFAULT]
  return codexEffortOptions(catalogs.CODEX, draft.model, draft.effort)
}

export function queueModelEffort(draft: QueueLaunchDraft, catalogs: QueueLaunchCatalogs, changingModel: boolean): string {
  if (draft.effort === 'default') return draft.effort
  if (draft.provider === 'CLAUDE') {
    const support = claudeEffortSupport(claudeCatalogEntry(catalogs.CLAUDE, draft.model))
    const level = CLAUDE_EFFORT_CHOICES.find((candidate) => candidate === draft.effort)
    return level && offersClaudeEffort(support, level) ? level : 'default'
  }
  if (draft.provider === 'ANTIGRAVITY' || draft.model === 'default') return 'default'
  const known = catalogs.CODEX.some(({ model }) => model === draft.model)
  if (!known && !changingModel) return draft.effort
  return codexModelTakesEffort(catalogs.CODEX, draft.model, draft.effort) ? draft.effort : 'default'
}

export function queueLaunchRequest(
  taskId: TaskId,
  draft: QueueLaunchDraft,
  planningSessionId?: TerminalId
): QueueTaskRequest {
  const base = planningSessionId ? { taskId, planningSessionId } : { taskId }
  const options = {
    model: draft.model === 'default' ? null : draft.model,
    effort: draft.effort === 'default' ? null : draft.effort
  }
  if (draft.provider === 'CLAUDE') return { ...base, provider: 'CLAUDE', claudeOptions: options }
  if (draft.provider === 'ANTIGRAVITY') {
    return {
      ...base,
      provider: 'ANTIGRAVITY',
      antigravityOptions: { model: options.model, skipPermissions: antigravityPreferences().skipPermissions }
    }
  }
  return { ...base, provider: 'CODEX', codexOptions: { ...options, skipPermissions: codexPreferences().skipPermissions } }
}

export type QueueSessionState =
  | { readonly kind: 'none' }
  | { readonly kind: 'planning'; readonly sessionId: TerminalId; readonly label: string }
  | { readonly kind: 'blocked'; readonly message: string }

/** An unstarted Plan session closes on confirmation; any other live session still blocks queueing. */
export function queueSessionState(
  session: Pick<Terminal, 'id' | 'provider' | 'kind' | 'mode' | 'worksSteps' | 'live'> | null
): QueueSessionState {
  if (!session?.live) return { kind: 'none' }
  const label = `${SESSION_PROVIDER_LABEL[session.provider]} ${sessionViewLabel(session.kind)}`
  if (session.mode === 'PLAN' && !session.worksSteps) {
    return { kind: 'planning', sessionId: session.id, label }
  }
  return { kind: 'blocked', message: `Close the live ${label} before queueing this task.` }
}

export function queueSessionBlocker(
  session: Pick<Terminal, 'id' | 'provider' | 'kind' | 'mode' | 'worksSteps' | 'live'> | null
): string | null {
  const state = queueSessionState(session)
  return state.kind === 'blocked' ? state.message : null
}

export function queueLaunchLabels(item: RunQueueItem): { model: string; effort: string } {
  if (item.provider === 'CLAUDE') {
    if (!item.claudeOptions) return { model: 'Queue model', effort: 'Queue effort' }
    return {
      model: claudeModelLabel(item.claudeOptions.model) ?? ACCOUNT_DEFAULT.label,
      effort: claudeEffortLabel(item.claudeOptions.effort) ?? ACCOUNT_DEFAULT.label
    }
  }
  if (item.provider === 'ANTIGRAVITY') {
    return {
      model: item.antigravityOptions?.model ?? ACCOUNT_DEFAULT.label,
      effort: ACCOUNT_DEFAULT.label
    }
  }

  return {
    model: item.codexOptions?.model ?? ACCOUNT_DEFAULT.label,
    effort: item.codexOptions?.effort ? codexEffortLabel(item.codexOptions.effort) : ACCOUNT_DEFAULT.label
  }
}
