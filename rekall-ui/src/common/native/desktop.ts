import type { SessionProvider } from '@/features/claude/model/session-provider'
import type { TaskId } from '@/model/branded'
import type { SpeechHost } from '@/features/voice/model/speech'
import type { VoiceHost } from '@/features/voice/model/voice'

export interface ClaudeCodeLaunch {
  readonly directory: string
  readonly anchors: string
  readonly taskId?: TaskId
  readonly skipPermissions: boolean
  readonly provider?: SessionProvider
  readonly model?: string
  readonly effort?: string
}

/** A system notification the native host posts. */
export interface DesktopNotice {
  readonly title: string
  readonly body: string
}

/** The operating system the native host was built for. */
export type DesktopPlatform = 'macos' | 'windows' | 'linux'

export interface DesktopHost extends VoiceHost, SpeechHost {
  pickFolder(currentPath: string): Promise<string | null>

  /** Set by the host; absent in a browser tab. */
  platform?: DesktopPlatform

  openInClaudeCode?(launch: ClaudeCodeLaunch): Promise<string>

  /** Posts a system notification; resolves false when the system refused it. */
  notify?(notice: DesktopNotice): Promise<boolean>

  /** Opens a web page in the browser; rejects with the reason it could not. */
  openExternalLink?(url: string): Promise<void>

  /** Stand in for the native titlebar buttons the window draws none of. */
  closeWindow?(): Promise<void>
  minimizeWindow?(): Promise<void>
  toggleMaximizeWindow?(): Promise<void>

  /** True where the window can install a release over itself (macOS). */
  installsUpdates?: boolean

  /**
   * Installs the newest release over this app and restarts into it (macOS). Resolves false when
   * the user chose to keep a live Claude session; rejects with the reason the install failed.
   */
  installUpdate?(): Promise<boolean>

  /** Answers the question the shell put to `LeaveDialog`; null when the console cannot ask it. */
  answerLeave?(confirmed: boolean | null): Promise<void>
}

declare global {
  interface Window {
    rekallDesktop?: DesktopHost
    /** Set while `LeaveDialog` listens for the shell's question about quitting. */
    rekallLeaveReady?: boolean
  }
}

export function canLaunchClaudeCode(): boolean {
  return typeof window.rekallDesktop?.openInClaudeCode === 'function'
}

export async function launchClaudeCode(launch: ClaudeCodeLaunch): Promise<string> {
  const host = window.rekallDesktop
  if (typeof host?.openInClaudeCode !== 'function') {
    throw new Error('This window cannot open a terminal.')
  }
  return host.openInClaudeCode(launch)
}

/** True when the window can put a newer release in place itself rather than link to it. */
export function canInstallUpdate(): boolean {
  const host = window.rekallDesktop
  return host?.installsUpdates === true && typeof host.installUpdate === 'function'
}

export async function installUpdate(): Promise<boolean> {
  const host = window.rekallDesktop
  if (typeof host?.installUpdate !== 'function') {
    throw new Error('This window cannot install an update.')
  }
  return host.installUpdate()
}

export async function answerLeave(confirmed: boolean): Promise<void> {
  await window.rekallDesktop?.answerLeave?.(confirmed)
}

export function desktopHost(): DesktopHost | null {
  return typeof window.rekallDesktop?.pickFolder === 'function' ? window.rekallDesktop : null
}

/** True inside the Tauri window, false in a browser tab: the two share this frontend. */
export function isDesktopApp(): boolean {
  return typeof window.rekallDesktop !== 'undefined'
}

/** The platform of the native host, or null in a browser tab. */
export function desktopPlatform(): DesktopPlatform | null {
  return window.rekallDesktop?.platform ?? null
}

export function canOpenExternalLink(): boolean {
  return typeof window.rekallDesktop?.openExternalLink === 'function'
}

export async function openExternalLink(url: string): Promise<void> {
  await window.rekallDesktop?.openExternalLink?.(url)
}

export async function closeWindow(): Promise<void> {
  await window.rekallDesktop?.closeWindow?.()
}

export async function minimizeWindow(): Promise<void> {
  await window.rekallDesktop?.minimizeWindow?.()
}

export async function toggleMaximizeWindow(): Promise<void> {
  await window.rekallDesktop?.toggleMaximizeWindow?.()
}

export async function pickFolder(currentPath: string): Promise<string | null> {
  const host = desktopHost()
  if (!host) return null
  try {
    const chosen = await host.pickFolder(currentPath)
    return typeof chosen === 'string' && chosen.length > 0 ? chosen : null
  } catch {
    return null
  }
}
