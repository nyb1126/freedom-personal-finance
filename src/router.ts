import { createRouter, createWebHashHistory } from 'vue-router'
import { useAppStore } from './stores/app'
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/dashboard' },
    { path: '/onboarding', component: () => import('./views/OnboardingView.vue') },
    { path: '/dashboard', component: () => import('./views/DashboardView.vue') },
    { path: '/assets', component: () => import('./views/AssetsView.vue') },
    { path: '/assets/new', component: () => import('./views/AccountView.vue') },
    { path: '/assets/:id', component: () => import('./views/AccountView.vue') },
    { path: '/snapshots', component: () => import('./views/SnapshotsView.vue') },
    { path: '/snapshots/:month', component: () => import('./views/SnapshotView.vue') },
    { path: '/cashflow', component: () => import('./views/CashflowView.vue') },
    { path: '/cashflow/salary', component: () => import('./views/SalaryView.vue') },
    { path: '/planning', component: () => import('./views/PlanningView.vue') },
    { path: '/planning/compare', component: () => import('./views/CompareView.vue') },
    { path: '/planning/:id', component: () => import('./views/PlanView.vue') },
    { path: '/settings', component: () => import('./views/SettingsView.vue') },
    { path: '/settings/backup', component: () => import('./views/BackupView.vue') },
    { path: '/settings/import', component: () => import('./views/ImportView.vue') },
    { path: '/reports', component: () => import('./views/ReportsView.vue') },
    { path: '/goals', component: () => import('./views/GoalsView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
  ],
})
router.beforeEach(async (to) => {
  const app = useAppStore()
  if (!app.data) await app.reload()
  if (!app.data?.household && !['/onboarding', '/settings/backup'].includes(to.path))
    return '/onboarding'
  if (app.data?.household && to.path === '/onboarding') return '/dashboard'
})
