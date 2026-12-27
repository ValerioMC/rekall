import type { CSSProperties } from 'vue'
import type { Turn } from '@/features/talk/lib/turn'

export interface PauseFill {
  readonly startedAt: number
  readonly endsAt: number
}

export function fullAt(now: number): PauseFill {
  return { startedAt: now, endsAt: now }
}

export function fillOf({ phase, changesAt }: Turn, shown: PauseFill | null, now: number): PauseFill | null {
  if (phase === 'settling' || phase === 'over') return shown ?? fullAt(now)
  if (phase !== 'pausing' || changesAt === null) return null
  return shown?.endsAt === changesAt ? shown : { startedAt: now, endsAt: changesAt }
}

export function fillTiming({ startedAt, endsAt }: PauseFill, now: number): CSSProperties {
  return { animationDuration: `${endsAt - startedAt}ms`, animationDelay: `${startedAt - now}ms` }
}
