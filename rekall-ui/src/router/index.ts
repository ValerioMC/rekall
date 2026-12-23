import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/projects' },
    { path: '/work', redirect: '/projects' },
    { path: '/work/board', redirect: '/projects' },
    { path: '/task/:id/:tab?/:noteId?', name: 'task', component: () => import('@/App.vue') },
    { path: '/review/knowledge', name: 'review-knowledge', component: () => import('@/App.vue') },
    { path: '/review/:key?', name: 'review', component: () => import('@/App.vue') },
    { path: '/console', name: 'console', component: () => import('@/App.vue') },
    {
      path: '/',
      component: () => import('@/features/catalog/components/CatalogShell.vue'),
      children: [
        {
          path: 'projects',
          name: 'projects',
          component: () => import('@/features/catalog/components/ProjectListPage.vue')
        },
        {
          path: 'summary/:id',
          name: 'project-summary',
          component: () => import('@/features/catalog/components/ProjectSummaryPage.vue')
        },
        {
          path: 'companies/:id?',
          name: 'companies',
          component: () => import('@/features/catalog/components/CompanyPage.vue')
        },
        {
          path: 'connections/:id?',
          name: 'connections',
          component: () => import('@/features/connection/components/ConnectionsPage.vue')
        }
      ]
    },
    {
      path: '/projects/:id/:tab(pages|components)',
      redirect: (to) => ({ path: `/projects/${String(to.params.id)}/knowledge` })
    },
    {
      path: '/projects/:id/:tab?/:view?/:record?/:sub?',
      name: 'project-detail',
      component: () => import('@/features/catalog/components/ProjectDetailPage.vue'),
      props: (route) => ({
        ...route.params,
        entry: typeof route.query['entry'] === 'string' ? route.query['entry'] : undefined
      })
    },
    {
      path: '/companies/:id/connections',
      redirect: (to) => ({ name: 'connections', params: {}, query: { company: String(to.params.id) } })
    },
    {
      path: '/report',
      name: 'report',
      component: () => import('@/features/time/components/TimePage.vue')
    },
    {
      path: '/provider-report',
      name: 'provider-report',
      component: () => import('@/features/provider-report/components/ProviderReportPage.vue')
    },
    {
      path: '/diagrams',
      name: 'diagrams',
      meta: { customHeader: true },
      component: () => import('@/features/diagram/components/DiagramsPage.vue')
    },
    {
      path: '/exports',
      name: 'exports',
      meta: { customHeader: true },
      component: () => import('@/features/export/components/ExportsPage.vue')
    },
    {
      path: '/security',
      name: 'security',
      meta: { customHeader: true },
      component: () => import('@/features/vulnerability/components/SecurityPage.vue')
    },
    {
      path: '/claude',
      name: 'claude',
      meta: { customHeader: true },
      component: () => import('@/features/claude-resources/components/ClaudeResourcesPage.vue')
    },
    {
      path: '/principles/:setId?',
      name: 'principles',
      meta: { customHeader: true },
      component: () => import('@/features/principles/components/PrinciplesPage.vue')
    },
    {
      path: '/settings/:section?/:topic?',
      name: 'settings',
      component: () => import('@/features/settings/components/SettingsPage.vue')
    },
    {
      path: '/calendar',
      name: 'calendar',
      component: () => import('@/features/time/components/TimePage.vue')
    }
  ]
})
