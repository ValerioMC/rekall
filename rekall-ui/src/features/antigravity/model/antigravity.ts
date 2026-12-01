export interface AntigravityModel {
  readonly model: string
  readonly displayName: string
}

export type AntigravitySetupStatus = 'CONNECTED' | 'NOT_CONNECTED' | 'CLI_MISSING'

export interface AntigravitySetup {
  readonly status: AntigravitySetupStatus
}

export interface AntigravityUsageBucket {
  readonly id: string
  readonly group: string
  readonly name: string
  readonly window: string
  readonly usedPercent: number
  readonly resetsAt: string | null
}

export type AntigravityUsage =
  | { readonly status: 'CLI_MISSING' }
  | { readonly status: 'UNAVAILABLE' }
  | {
      readonly status: 'OK'
      readonly buckets: readonly AntigravityUsageBucket[]
      readonly fetchedAt: string
    }
