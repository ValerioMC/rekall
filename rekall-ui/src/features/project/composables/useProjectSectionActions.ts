import { computed, ref } from 'vue'
import { useAsyncAction } from '@/composables/useAsyncAction'
import { pageNamed, type ReferencePage } from '@/common/markdown/page-reference'
import { canMovePage, contextMoved, layoutOf, pageMovedToContext, pageMovedWithin, sameLayout } from '@/features/project/lib/section-layout'
import { sectionOfFile, type SectionFile } from '@/features/project/lib/section-file'
import { useProjectSectionsStore } from '@/features/project/store/projectSections.store'
import type { Direction } from '@/features/project/lib/section-order'
import type { ProjectSection } from '@/features/project/model/project-section'
import type { ContextPlacement, SectionContext } from '@/features/project/model/section-context'
import type { ProjectId, ProjectSectionId, SectionContextId } from '@/model/branded'

/** What a person does to a project's pages and areas. `open` shows a page, or the first one when given `null`. */
export function useProjectSectionActions(projectId: () => ProjectId, open: (id: ProjectSectionId | null) => void) {
  const store = useProjectSectionsStore()
  const { run } = useAsyncAction()

  const sections = computed(() => store.sectionsOf(projectId()))
  const contexts = computed(() => store.contextsOf(projectId()))
  const layout = computed(() => layoutOf(contexts.value, sections.value))
  const pages = computed<ReferencePage[]>(() =>
    sections.value.map((section) => ({
      title: section.title,
      contextTitle: contexts.value.find((context) => context.id === section.contextId)?.title ?? '',
      characters: section.bodyMarkdown.length
    }))
  )
  const creating = ref(false)
  const deletingContext = ref<SectionContext | null>(null)
  const replacing = ref<{ section: ProjectSection; file: SectionFile } | null>(null)

  async function create(title: string, contextId: SectionContextId | null): Promise<void> {
    creating.value = true
    const created = await run(() => store.create(projectId(), title, '', contextId ?? undefined))
    creating.value = false
    if (created) open(created.id)
  }

  /** A chosen file becomes a new page, or, with a `target`, waits to be confirmed as that page's text. */
  async function takeFile(file: File, target: ProjectSection | null): Promise<void> {
    const read = await run(async () => sectionOfFile(file.name, await file.text()))
    if (!read) return
    if (target) replacing.value = { section: target, file: read }
    else await importAsNew(read)
  }

  async function importAsNew(file: SectionFile): Promise<void> {
    const created = await run(() => store.create(projectId(), file.title, file.body), `Imported ${file.title}`)
    if (created) open(created.id)
  }

  async function confirmReplace(): Promise<void> {
    const pending = replacing.value
    replacing.value = null
    if (!pending) return
    await run(() => store.update(pending.section.id, { bodyMarkdown: pending.file.body }), `Replaced the text of ${pending.section.title}`)
  }

  async function arrange(placements: readonly ContextPlacement[]): Promise<void> {
    if (sameLayout(placements, layout.value)) return
    await run(() => store.arrange(projectId(), placements))
  }

  function canMove(id: ProjectSectionId, direction: Direction): boolean {
    return canMovePage(layout.value, id, direction)
  }

  function move(id: ProjectSectionId, direction: Direction): Promise<void> {
    return arrange(pageMovedWithin(layout.value, id, direction))
  }

  function movePage(id: ProjectSectionId, contextId: SectionContextId, beforeId: ProjectSectionId | null): Promise<void> {
    return arrange(pageMovedToContext(layout.value, id, contextId, beforeId))
  }

  async function createContext(title: string): Promise<void> {
    await run(() => store.createContext(projectId(), title))
  }

  async function renameContext(id: SectionContextId, title: string): Promise<void> {
    await run(() => store.renameContext(id, title))
  }

  function moveContext(id: SectionContextId, direction: Direction): Promise<void> {
    return arrange(contextMoved(layout.value, id, direction))
  }

  function askToDeleteContext(id: SectionContextId): void {
    deletingContext.value = contexts.value.find((context) => context.id === id) ?? null
  }

  async function confirmDeleteContext(): Promise<void> {
    const target = deletingContext.value
    deletingContext.value = null
    if (!target) return
    await run(() => store.removeContext(projectId(), target.id).then(() => true), `Deleted the area ${target.title}`)
  }

  function openPageTitled(title: string): void {
    const page = pageNamed(pages.value, title)
    const found = page && sections.value.find((section) => section.title === page.title)
    if (found) open(found.id)
  }

  async function remove(section: ProjectSection): Promise<void> {
    const removed = await run(() => store.remove(projectId(), section.id).then(() => true), `Deleted ${section.title}`)
    if (removed) open(null)
  }

  return {
    sections,
    contexts,
    pages,
    creating,
    deletingContext,
    replacing,
    create,
    takeFile,
    confirmReplace,
    canMove,
    move,
    movePage,
    createContext,
    renameContext,
    moveContext,
    askToDeleteContext,
    confirmDeleteContext,
    openPageTitled,
    remove
  }
}
