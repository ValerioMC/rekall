import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { ApiError } from '@/api/client'
import {
  createDiagram,
  deleteDiagram,
  fetchDiagram,
  fetchDiagramDrift,
  fetchDiagramDriftSummaries,
  fetchDiagrams,
  relinkDiagram
} from '@/features/diagram/api/diagrams.api'
import { launchChoices } from '@/common/config/session-launch'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useToastStore } from '@/stores/toast.store'
import type { Diagram, DiagramDraft, DiagramDrift, DiagramDriftSummary, DiagramKind, DiagramStreamEvent, DiagramSummary } from '@/features/diagram/model/diagram'
import type { DiagramId, ProjectId, TaskId, TerminalId } from '@/model/branded'

/**
 * What to generate: a project, optionally one of its tasks, the request and the types asked for.
 * A walkthrough is always sequences, so its kinds are `sequence` and a session chooses how many.
 */
export interface GenerationRequest {
  readonly projectId: ProjectId
  readonly taskId: TaskId | null
  readonly request: string
  readonly kinds: readonly DiagramKind[]
  readonly walkthrough: boolean
}

/** A generation asked for and not yet answered: a session is working on it in a terminal. */
export interface PendingGeneration extends GenerationRequest {
  /** The stored diagram the session brings up to date in place; null when it writes a new one. */
  readonly reconciles: DiagramId | null
  readonly key: number
  readonly terminalId: TerminalId
  readonly startedAt: number
}

const PENDING_STORAGE_KEY = 'rekall.diagram.pending.v3'

/** The relink refusal that means "commit first" or "this needs a session", which the reader acts on rather than a failure. */
const RELINK_REFUSED = 409

/** Pending generations outlive a reload within the tab; storage may be blocked, then they simply do not. */
function readPending(): PendingGeneration[] {
  try {
    const raw = sessionStorage.getItem(PENDING_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as PendingGeneration[]) : []
  } catch {
    return []
  }
}

function writePending(pending: readonly PendingGeneration[]): void {
  try {
    sessionStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(pending))
  } catch {
    // Storage is a convenience: without it a reload forgets what was being generated.
  }
}

/**
 * The gallery and the one diagram open. Summaries are the gallery; a full diagram is fetched
 * when opened and kept, since its sheets do not change unless an event says so. Drift is read
 * again whenever a diagram opens or changes, since the code moves without any event.
 */
export const useDiagramStore = defineStore('diagram', () => {
  const summaries = ref<DiagramSummary[]>([])
  const cache = ref<Readonly<Record<string, Diagram>>>({})
  const selectedId = ref<DiagramId | null>(null)
  const loaded = ref(false)
  const opening = ref(false)
  const pending = ref<PendingGeneration[]>(readPending())
  /** The last diagram a session delivered, so the gallery can mark its arrival once. */
  const arrivedId = ref<DiagramId | null>(null)
  const driftById = ref<Readonly<Record<string, DiagramDriftSummary>>>({})
  const drifts = ref<Readonly<Record<string, DiagramDrift>>>({})
  /** Why the last Update shifted lines on a diagram was refused, until it is asked again. */
  const relinkRefusals = ref<Readonly<Record<string, string>>>({})
  let nextPendingKey = pending.value.reduce((highest, generation) => Math.max(highest, generation.key + 1), 0)

  const current = computed<Diagram | null>(() => (selectedId.value ? cache.value[selectedId.value] ?? null : null))
  const currentDrift = computed<DiagramDrift | null>(() => (selectedId.value ? drifts.value[selectedId.value] ?? null : null))

  /** Also settles generations whose diagram arrived while no stream was listening. */
  async function load(): Promise<void> {
    summaries.value = await fetchDiagrams()
    loaded.value = true
    settleAnswered(summaries.value)
  }

  async function open(id: DiagramId): Promise<void> {
    selectedId.value = id
    if (!cache.value[id]) await fetchIntoCache(id)
    await refreshDrift(id)
  }

  async function fetchIntoCache(id: DiagramId): Promise<void> {
    opening.value = true
    try {
      const diagram = await fetchDiagram(id)
      cache.value = { ...cache.value, [id]: diagram }
    } finally {
      opening.value = false
    }
  }

  /** The drift of every diagram, or of one project's, for the gallery's cards. */
  async function loadDriftSummaries(projectId: ProjectId | null = null): Promise<void> {
    const read = await fetchDiagramDriftSummaries(projectId)
    driftById.value = { ...driftById.value, ...Object.fromEntries(read.map((summary) => [summary.diagramId, summary])) }
  }

  async function refreshDrift(id: DiagramId): Promise<void> {
    const drift = await fetchDiagramDrift(id)
    drifts.value = { ...drifts.value, [id]: drift }
    driftById.value = { ...driftById.value, [id]: toDriftSummary(drift) }
  }

  /** Update shifted lines: moves every shifted link to its new lines without a session. A refusal is kept for the reader, not thrown. */
  async function relinkShifted(id: DiagramId): Promise<void> {
    relinkRefusals.value = without(relinkRefusals.value, id)
    const relinked = await relinkOrRefusal(id)
    if (relinked === null) return
    cache.value = { ...cache.value, [id]: relinked }
    upsertSummary(relinked)
    await refreshDrift(id)
    useToastStore().notify(relinked.commitHash ? `Shifted lines updated. The links match the code at ${relinked.commitHash.slice(0, 7)}.` : 'Shifted lines updated.')
  }

  async function relinkOrRefusal(id: DiagramId): Promise<Diagram | null> {
    try {
      return await relinkDiagram(id)
    } catch (caught) {
      if (!(caught instanceof ApiError) || caught.status !== RELINK_REFUSED) throw caught
      relinkRefusals.value = { ...relinkRefusals.value, [id]: caught.message }
      return null
    }
  }

  /**
   * Opens a session on `/rk <anchors> reconcile diagram:<id>`, on the diagram's task when it has
   * one, else on its project. The session replaces the diagram in place; the event stream brings it back.
   */
  async function reconcile(diagram: Diagram): Promise<PendingGeneration> {
    const terminals = useTerminalStore()
    const launch = { ...launchChoices(), mode: 'RECONCILE_DIAGRAM' as const, diagramId: diagram.id }
    const terminal = diagram.taskId ? await terminals.openForTask(diagram.taskId, launch) : await terminals.openForProject(diagram.projectId, launch)
    const asked: GenerationRequest = { projectId: diagram.projectId, taskId: diagram.taskId, request: diagram.title, kinds: diagram.kinds, walkthrough: diagram.walkthrough }
    return track(asked, terminal.id, diagram.id)
  }

  function close(): void {
    selectedId.value = null
  }

  async function remove(id: DiagramId): Promise<void> {
    await deleteDiagram(id)
    forget(id)
  }

  async function importDiagram(draft: DiagramDraft): Promise<Diagram> {
    const created = await createDiagram(draft)
    upsertSummary(created)
    cache.value = { ...cache.value, [created.id]: created }
    selectedId.value = created.id
    return created
  }

  /**
   * Starts the generation workflow: a terminal on the task, or on the project alone, opened on
   * `/rk <anchors> generate kinds:… "<request>"`, or `explain "<request>"` for a walkthrough. The
   * diagram comes back through the event stream.
   */
  async function generate(asked: GenerationRequest): Promise<PendingGeneration> {
    const terminals = useTerminalStore()
    const mode = asked.walkthrough ? ('EXPLAIN' as const) : ('GENERATE' as const)
    const launch = { ...launchChoices(), mode, request: asked.request, kinds: asked.walkthrough ? [] : asked.kinds }
    const terminal = asked.taskId ? await terminals.openForTask(asked.taskId, launch) : await terminals.openForProject(asked.projectId, launch)
    return track(asked, terminal.id, null)
  }

  function track(asked: GenerationRequest, terminalId: TerminalId, reconciles: DiagramId | null): PendingGeneration {
    const generation: PendingGeneration = { ...asked, reconciles, key: nextPendingKey++, terminalId, startedAt: Date.now() }
    setPending([generation, ...pending.value.filter((known) => known.terminalId !== terminalId)])
    return generation
  }

  /** The session reconciling this diagram now, if one is. */
  function reconciling(id: DiagramId): PendingGeneration | null {
    return pending.value.find((generation) => generation.reconciles === id) ?? null
  }

  function dismissPending(key: number): void {
    setPending(pending.value.filter((generation) => generation.key !== key))
  }

  function setPending(next: PendingGeneration[]): void {
    pending.value = next
    writePending(next)
  }

  /** A diagram written or deleted anywhere: a session, another window, this one. */
  async function applyEvent(event: DiagramStreamEvent): Promise<void> {
    if (event.deleted || !event.diagram) {
      forget(event.diagramId)
      return
    }
    const summary = event.diagram
    upsertSummary(summary)
    cache.value = without(cache.value, summary.id)
    settleAnswered([summary])
    if (selectedId.value === summary.id) await open(summary.id)
    else await refreshDrift(summary.id)
  }

  /** Dismisses every pending generation one of these diagrams answers; the latest generation's answer is marked as arrived. */
  function settleAnswered(candidates: readonly DiagramSummary[]): void {
    const answerOf = (generation: PendingGeneration): DiagramSummary | undefined => candidates.find((summary) => answers(summary, generation))
    const answered = pending.value.filter((generation) => answerOf(generation) !== undefined)
    const latest = answered[0]
    if (!latest) return
    setPending(pending.value.filter((generation) => !answered.includes(generation)))
    arrivedId.value = answerOf(latest)?.id ?? null
  }

  function upsertSummary(summary: DiagramSummary): void {
    const rest = summaries.value.filter((known) => known.id !== summary.id)
    summaries.value = [toSummary(summary), ...rest]
  }

  function forget(id: DiagramId): void {
    summaries.value = summaries.value.filter((known) => known.id !== id)
    cache.value = without(cache.value, id)
    drifts.value = without(drifts.value, id)
    driftById.value = without(driftById.value, id)
    if (selectedId.value === id) selectedId.value = null
  }

  return {
    summaries,
    selectedId,
    current,
    loaded,
    opening,
    pending,
    arrivedId,
    driftById,
    currentDrift,
    relinkRefusals,
    load,
    open,
    close,
    remove,
    importDiagram,
    generate,
    reconcile,
    reconciling,
    relinkShifted,
    loadDriftSummaries,
    refreshDrift,
    dismissPending,
    applyEvent
  }
})

/** A generation is answered by a diagram on its project and task written after it started; an older one cannot be its answer. A reconciliation only by its own diagram. */
function answers(summary: DiagramSummary, generation: PendingGeneration): boolean {
  if (generation.reconciles !== null && summary.id !== generation.reconciles) return false
  const sameOrigin = summary.projectId === generation.projectId && summary.taskId === generation.taskId
  return sameOrigin && Date.parse(summary.updatedAt) >= generation.startedAt
}

function without<T>(record: Readonly<Record<string, T>>, id: string): Record<string, T> {
  const kept = { ...record }
  delete kept[id]
  return kept
}

function toDriftSummary(drift: DiagramDrift): DiagramDriftSummary {
  return { diagramId: drift.diagramId, status: drift.status, driftedCount: drift.driftedLinks.length, canRelinkLines: drift.canRelinkLines }
}

function toSummary(diagram: DiagramSummary): DiagramSummary {
  return {
    id: diagram.id,
    projectId: diagram.projectId,
    taskId: diagram.taskId,
    title: diagram.title,
    question: diagram.question,
    kinds: diagram.kinds,
    walkthrough: diagram.walkthrough,
    commitHash: diagram.commitHash,
    createdAt: diagram.createdAt,
    updatedAt: diagram.updatedAt
  }
}
