/** Something a page counts that needs the reader, shown beside it in the menu and summed on the key. */
export type NavAlert = 'open-vulnerabilities' | 'review-queue'

export type NavAlertTone = 'danger' | 'accent'

export type NavIcon = 'review' | 'projects' | 'time' | 'library' | 'security' | 'settings'

/** One thing a page can show, which the search palette finds by name. */
export type NavView = Readonly<{
  to: string
  label: string
  hint: string
}>

/**
 * One row of the header menu. `holds` says what is on the page, `routes` are every route name it
 * owns, `apart` rules it off from the rows above and `alert` names the count it wears.
 */
export type NavPage = Readonly<{
  to: string
  label: string
  holds: string
  icon: NavIcon
  routes: readonly string[]
  views: readonly NavView[]
  alert?: NavAlert
  apart?: boolean
}>

export const NAV_PAGES: readonly NavPage[] = [
  {
    to: '/review',
    label: 'Review',
    holds: 'Claims and knowledge changes waiting for you',
    icon: 'review',
    routes: ['review', 'review-knowledge'],
    views: [
      { to: '/review', label: 'Review', hint: 'Claims waiting for your decision' },
      { to: '/review/knowledge', label: 'Review · Knowledge', hint: 'Knowledge changes waiting across projects' }
    ],
    alert: 'review-queue'
  },
  {
    to: '/projects',
    label: 'Projects',
    holds: 'Projects, companies and connections',
    icon: 'projects',
    routes: ['projects', 'project-summary', 'project-detail', 'task', 'console', 'companies', 'connections'],
    views: [
      { to: '/projects', label: 'Projects', hint: 'Every project and its folder' },
      { to: '/companies', label: 'Companies', hint: 'Who the work is for' },
      { to: '/connections', label: 'Connections', hint: 'Accounts and servers shared across projects' }
    ]
  },
  {
    to: '/report',
    label: 'Time',
    holds: 'Hours, calendar and provider tokens',
    icon: 'time',
    routes: ['report', 'calendar', 'provider-report'],
    views: [
      { to: '/report', label: 'Time', hint: 'Time tracked: report and calendar' },
      { to: '/provider-report', label: 'Provider tokens', hint: 'Report of tokens and closures by provider' }
    ]
  },
  {
    to: '/diagrams',
    label: 'Library',
    holds: 'Diagrams, exports, Claude files and principles',
    icon: 'library',
    routes: ['diagrams', 'exports', 'claude', 'principles'],
    views: [
      { to: '/diagrams', label: 'Diagrams', hint: 'Generated diagrams' },
      { to: '/exports', label: 'Exports', hint: 'PDF and Word files you exported' },
      { to: '/claude', label: 'Claude files', hint: 'Instructions, memories and skills' },
      { to: '/principles', label: 'Principles', hint: 'Coding principles by language and topic' }
    ]
  },
  {
    to: '/security',
    label: 'Security',
    holds: 'Critical advisories in your projects',
    icon: 'security',
    routes: ['security'],
    views: [{ to: '/security', label: 'Security', hint: 'Critical advisories and the projects they reach' }],
    alert: 'open-vulnerabilities'
  },
  {
    to: '/settings',
    label: 'Settings',
    holds: 'Databases, sessions and appearance',
    icon: 'settings',
    routes: ['settings'],
    views: [{ to: '/settings', label: 'Settings', hint: 'Databases, appearance, review, sessions and backups' }],
    apart: true
  }
]

export function viewsOf(pages: readonly NavPage[]): readonly NavView[] {
  return pages.flatMap((page) => page.views)
}

/** The page on display, so the menu key can wear its name; `null` when the reader is elsewhere. */
export function activePageIn(pages: readonly NavPage[], routeName: string | null): NavPage | null {
  return pages.find((page) => routeName !== null && page.routes.includes(routeName)) ?? null
}

/** What an alert count says, read out and shown on hover. */
export function alertLabel(alert: NavAlert | undefined, count: number): string {
  if (alert === 'open-vulnerabilities') return `${count} critical ${count === 1 ? 'advisory reaches' : 'advisories reach'} your projects`
  if (alert === 'review-queue') return `${count} waiting for your review`
  return `${count} need attention`
}

/** Amber is for what waits on the reader to act; the danger tone is for a risk that exists whatever they do. */
export function alertTone(alert: NavAlert | undefined): NavAlertTone {
  return alert === 'open-vulnerabilities' ? 'danger' : 'accent'
}
