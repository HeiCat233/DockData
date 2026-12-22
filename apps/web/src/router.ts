import { createRouter, createWebHistory } from 'vue-router';
import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/report' },
  { path: '/report', name: 'report', component: () => import('./pages/ReportPage.vue'), meta: { title: '交互式指标报告' } },
  { path: '/explore', name: 'explore', component: () => import('./pages/ExplorePage.vue'), meta: { title: '指标分析' } },
  { path: '/pipeline', name: 'pipeline', component: () => import('./pages/PipelinePage.vue'), meta: { title: '数据链路实验室' } },
  { path: '/rules', name: 'rules', component: () => import('./pages/RulesPage.vue'), meta: { title: '口径治理' } },
  { path: '/:pathMatch(.*)*', redirect: '/report' },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 };
  },
});
