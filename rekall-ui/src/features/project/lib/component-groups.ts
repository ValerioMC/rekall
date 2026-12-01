import { folderName, relativeToRoot } from '@/features/project/lib/component-folder'
import type { ProjectComponent } from '@/features/project/model/project-component'
import type { ProjectComponentId } from '@/model/branded'

/** Components shared by one parent folder. `key` is the parent folder, relative to the project folder when it is inside it. */
export interface ComponentGroup {
  readonly key: string
  readonly label: string
  readonly components: readonly ProjectComponent[]
}

/** A component alone in its parent folder: listed without a group, with that folder as a hint. */
export interface LoneComponent {
  readonly component: ProjectComponent
  readonly where: string
}

export interface GroupedComponents {
  readonly groups: readonly ComponentGroup[]
  readonly lone: readonly LoneComponent[]
}

const PROJECT_ROOT = '.'
const FOLD_FROM = 9

const withForwardSlashes = (path: string): string => path.trim().replace(/\\/g, '/').replace(/\/+$/, '')

function parentOfRelative(relative: string): string {
  const cut = relative.lastIndexOf('/')
  return cut < 0 ? PROJECT_ROOT : relative.slice(0, cut)
}

function parentOfAbsolute(folder: string): string {
  const path = withForwardSlashes(folder)
  const cut = path.lastIndexOf('/')
  return cut <= 0 ? '/' : path.slice(0, cut)
}

function parentOf(folder: string, root: string | null): string {
  const relative = root === null ? null : relativeToRoot(folder, root)
  return relative === null ? parentOfAbsolute(folder) : parentOfRelative(relative)
}

function isInside(folder: string, root: string | null): boolean {
  return root !== null && relativeToRoot(folder, root) !== null
}

function labelOf(key: string, inside: boolean): string {
  if (key === PROJECT_ROOT) return 'Project root'
  return inside ? key : folderName(key)
}

function whereOf(key: string, inside: boolean): string {
  return key === PROJECT_ROOT ? 'root' : labelOf(key, inside)
}

interface Parent {
  readonly inside: boolean
  readonly members: ProjectComponent[]
}

/** Groups components by the folder that holds them, in the order of each group's first component. A folder holding one component makes no group. */
export function groupComponents(components: readonly ProjectComponent[], projectFolder: string | null): GroupedComponents {
  const byParent = new Map<string, Parent>()
  for (const component of components) {
    const key = parentOf(component.folder, projectFolder)
    const parent = byParent.get(key) ?? { inside: isInside(component.folder, projectFolder), members: [] }
    parent.members.push(component)
    byParent.set(key, parent)
  }
  const groups: ComponentGroup[] = []
  const lone: LoneComponent[] = []
  for (const [key, { inside, members }] of byParent) {
    const [first] = members
    if (members.length > 1) groups.push({ key, label: labelOf(key, inside), components: members })
    else if (first) lone.push({ component: first, where: whereOf(key, inside) })
  }
  return { groups, lone }
}

export function groupKeyOf(grouped: GroupedComponents, id: ProjectComponentId | null): string | null {
  return grouped.groups.find((group) => group.components.some((component) => component.id === id))?.key ?? null
}

/** Every group while the list is short; with many components only the group holding the one in view. */
export function initiallyOpenKeys(grouped: GroupedComponents, selectedId: ProjectComponentId | null): ReadonlySet<string> {
  const count = grouped.groups.reduce((total, group) => total + group.components.length, 0)
  if (count < FOLD_FROM) return new Set(grouped.groups.map((group) => group.key))
  const selectedKey = groupKeyOf(grouped, selectedId)
  return new Set(selectedKey === null ? [] : [selectedKey])
}
