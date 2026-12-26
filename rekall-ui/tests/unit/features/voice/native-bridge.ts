import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { vi } from 'vitest'

type ChannelMessage<Event> =
  | { readonly index: number; readonly message: Event }
  | { readonly index: number; readonly end: true }

type Deliver<Event> = (message: ChannelMessage<Event>) => void

function source(file: string): string {
  return readFileSync(join(__dirname, '../../../../../rekall-app/desktop/src/voice', file), 'utf8')
}

export function loadBridge<Desktop extends object, Event>(file: string) {
  const desktop = {} as Desktop
  let callback: Deliver<Event> | undefined
  const invoke = vi.fn<(command: string, args?: unknown) => Promise<unknown>>(async () => undefined)
  const unregisterCallback = vi.fn()
  runInNewContext(`${source('native_calls.js')}\n${source(file)}`, {
    window: {
      rekallDesktop: desktop,
      __TAURI_INTERNALS__: {
        invoke,
        unregisterCallback,
        transformCallback: (listener: Deliver<Event>) => {
          callback = listener
          return 7
        }
      }
    }
  })
  return {
    desktop,
    invoke,
    unregisterCallback,
    deliver(message: ChannelMessage<Event>): void {
      if (!callback) throw new Error('The bridge did not register a callback')
      callback(message)
    }
  }
}
