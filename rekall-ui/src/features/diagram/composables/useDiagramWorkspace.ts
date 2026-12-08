import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '@/api/client'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { useOpenSessionInPane } from '@/features/claude/composables/useOpenSessionInPane'
import { useTerminalStore } from '@/features/claude/store/terminal.store'
import { useDiagramStream } from '@/features/diagram/composables/useDiagramStream'
import { useDiagramStore, type GenerationRequest, type PendingGeneration } from '@/features/diagram/store/diagram.store'
import { useConsoleStore } from '@/stores/console.store'
import { useToastStore } from '@/stores/toast.store'
import type { DiagramDraft } from '@/features/diagram/model/diagram'
import type { DiagramId, TerminalId } from '@/model/branded'

/**
 * Shared state and actions for any screen that shows diagrams and opens one on the whole screen
 * (`Library → Diagrams` and `Project → Diagrams`). Syncs `?diagram=` and `?session=` with the route.
 */
export function useDiagramWorkspace() {
  const store = useDiagramStore()
  const console_ = useConsoleStore()
  const terminals = useTerminalStore()
  const toast = useToastStore()
  const route = useRoute()
  const router = useRouter()
  const openInPane = useOpenSessionInPane()
  const { run, isRunning } = useAsyncAction()

  useDiagramStream((event) => void store.applyEvent(event))

  const relinking = ref(false)
  const showGenerate = ref(false)
  const showExplain = ref(false)
  const showImport = ref(false)
  const generating = ref(false)
  const importing = ref(false)
  const importRefusal = ref<string | null>(null)
  const confirmingDelete = ref(false)
  const returnFocusId = ref<DiagramId | null>(null)

  const diagram = computed(() => store.current)
  const projectOf = computed(() => console_.projects.find((project) => project.id === diagram.value?.projectId) ?? null)
  const taskOf = computed(() => console_.tasks.find((task) => task.id === diagram.value?.taskId) ?? null)
  const siblings = computed(() =>
    store.summaries.filter((summary) => summary.projectId === diagram.value?.projectId && summary.id !== diagram.value?.id)
  )
  const endedTerminals = computed<ReadonlySet<string>>(
    () => new Set(terminals.terminals.filter((terminal) => !terminal.live).map((terminal) => terminal.id))
  )
  const knownTerminals = computed<ReadonlySet<string>>(() => new Set(terminals.terminals.map((terminal) => terminal.id)))
  /** A pending generation whose terminal this console no longer knows ended with the app. */
  const finished = computed<ReadonlySet<string>>(
    () =>
      new Set(
        store.pending
          .map((generation) => generation.terminalId)
          .filter((id) => endedTerminals.value.has(id) || !knownTerminals.value.has(id))
      )
  )

  const reconciling = computed(() => (diagram.value ? store.reconciling(diagram.value.id) : null))
  /** Where the session reconciling the open diagram works, while it is still running. */
  const reconcilingOn = computed(() => {
    const generation = reconciling.value
    const terminal = generation
      ? terminals.terminals.find((candidate) => candidate.id === generation.terminalId && candidate.live)
      : undefined
    return terminal?.anchors ?? null
  })

  const watchedId = computed(() => (typeof route.query.session === 'string' ? (route.query.session as TerminalId) : null))
  /** The drawer shows a terminal; a chat session is watched full-size instead. */
  const watched = computed(
    () => terminals.terminals.find((terminal) => terminal.id === watchedId.value && terminal.live && terminal.kind === 'TERMINAL') ?? null
  )

  const blast = computed(() =>
    diagram.value
      ? `Deletes “${diagram.value.title}” and its ${diagram.value.sheets.length} sheet(s). The code is not touched.`
      : ''
  )

  watch(
    () => route.query.diagram,
    (id) => {
      if (typeof id === 'string') void run(() => store.open(id as DiagramId))
      else store.close()
    },
    { immediate: true }
  )

  onUnmounted(() => store.close())

  function watchSession(id: TerminalId | null): void {
    const chatSession = terminals.terminals.find((terminal) => terminal.id === id && terminal.kind === 'CHAT')
    if (chatSession) {
      openInPane(chatSession)
      return
    }
    void router.replace({ query: { ...route.query, session: id ?? undefined } })
  }

  function show(id: DiagramId | null): void {
    if (id !== null) returnFocusId.value = id
    void router.push({ query: { ...route.query, diagram: id ?? undefined } })
  }

  async function generate(asked: GenerationRequest): Promise<void> {
    generating.value = true
    const started = await run(() => store.generate(asked))
    generating.value = false
    if (!started) return
    showGenerate.value = false
    showExplain.value = false
    show(null)
    const told = asked.walkthrough
      ? 'A session is following the code. The walkthrough appears here when it is done.'
      : 'A session is drawing it. It appears here when it is done.'
    toast.notify(told, { label: 'Watch', run: () => watchGeneration(started) })
  }

  function watchGeneration(generation: PendingGeneration): void {
    watchSession(generation.terminalId)
  }

  async function relinkCurrent(): Promise<void> {
    const current = diagram.value
    if (!current) return
    relinking.value = true
    await run(() => store.relinkShifted(current.id))
    relinking.value = false
  }

  async function reconcileCurrent(): Promise<void> {
    const current = diagram.value
    if (!current) return
    const started = await run(() => store.reconcile(current))
    if (started) {
      toast.notify('A session is reconciling this diagram with the current code. It updates here when it is done.', {
        label: 'Watch',
        run: () => watchGeneration(started)
      })
    }
  }

  function watchReconciling(): void {
    if (reconciling.value) watchGeneration(reconciling.value)
  }

  async function importDiagram(draft: DiagramDraft): Promise<void> {
    importing.value = true
    importRefusal.value = null
    try {
      const created = await store.importDiagram(draft)
      showImport.value = false
      show(created.id)
      toast.notify('Diagram imported.')
    } catch (caught) {
      importRefusal.value = caught instanceof ApiError ? caught.message : 'The diagram could not be imported.'
    } finally {
      importing.value = false
    }
  }

  async function removeCurrent(): Promise<void> {
    const current = diagram.value
    confirmingDelete.value = false
    if (!current) return
    const removed = await run(() => store.remove(current.id), 'Diagram deleted.')
    if (removed !== null) show(null)
  }

  async function stopWatched(): Promise<void> {
    const terminal = watched.value
    if (!terminal) return
    watchSession(null)
    await run(() => terminals.close(terminal.id))
  }

  return {
    store,
    console_,
    terminals,
    run,
    isRunning,
    relinking,
    showGenerate,
    showExplain,
    showImport,
    generating,
    importing,
    importRefusal,
    confirmingDelete,
    returnFocusId,
    diagram,
    projectOf,
    taskOf,
    siblings,
    finished,
    reconciling,
    reconcilingOn,
    watched,
    blast,
    show,
    watchSession,
    watchGeneration,
    generate,
    relinkCurrent,
    reconcileCurrent,
    watchReconciling,
    importDiagram,
    removeCurrent,
    stopWatched
  }
}
