/** The last segment of a folder path: what a component is called until someone names it. */
export function folderName(folder: string): string {
  const segments = folder.trim().split(/[\\/]+/).filter((segment) => segment !== '')
  return segments.at(-1) ?? folder.trim()
}

const withForwardSlashes = (path: string): string => path.trim().replace(/\\/g, '/').replace(/\/+$/, '')

/** The folder below `root`, `.` for the root itself, or `null` when it is not under it. */
export function relativeToRoot(folder: string, root: string): string | null {
  const base = withForwardSlashes(root)
  const path = withForwardSlashes(folder)
  if (path === base) return '.'
  return path.startsWith(`${base}/`) ? path.slice(base.length + 1) : null
}
