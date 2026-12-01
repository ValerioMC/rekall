import { fetchAntigravityUsage } from '@/features/antigravity/api/antigravity.api'
import type { AntigravityUsageBucket } from '@/features/antigravity/model/antigravity'
import type { AccountUsage, UsageLimit, UsageSeverity } from '@/model/account-usage'

export async function fetchAntigravityAccountUsage(refresh: boolean): Promise<AccountUsage> {
  const usage = await fetchAntigravityUsage(refresh)
  if (usage.status !== 'OK') {
    return { status: usage.status, limits: [], primary: null, fetchedAt: null, retryAt: null }
  }
  const ordered = orderBuckets(usage.buckets)
  const limits = ordered.map(usageLimit)
  const primary = limits.find((limit) => limit.key === 'gemini-5h') ?? limits[0] ?? null
  return { status: 'OK', limits, primary, fetchedAt: usage.fetchedAt, retryAt: null }
}

function orderBuckets(buckets: readonly AntigravityUsageBucket[]): AntigravityUsageBucket[] {
  const rank = (bucket: AntigravityUsageBucket): number => {
    const groupRank = bucket.id.startsWith('3p-') ? 2 : 0
    const windowRank = bucket.window === '5h' ? 0 : 1
    return groupRank + windowRank
  }
  return [...buckets].sort((left, right) => rank(left) - rank(right))
}

function usageLimit(bucket: AntigravityUsageBucket): UsageLimit {
  const percent = Math.min(100, Math.max(0, bucket.usedPercent))
  return {
    key: bucket.id,
    label: bucketLabel(bucket),
    percent,
    severity: usageSeverity(percent),
    resetsAt: bucket.resetsAt
  }
}

function bucketLabel(bucket: AntigravityUsageBucket): string {
  const group = bucket.group.replace(/\s+models$/i, '')
  const window = bucket.window === '5h' ? '5-hour' : bucket.window === 'weekly' ? 'Weekly' : bucket.window
  return `${group} · ${window}`
}

function usageSeverity(percent: number): UsageSeverity {
  if (percent >= 95) return 'CRITICAL'
  return percent >= 80 ? 'WARNING' : 'NORMAL'
}
