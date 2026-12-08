import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { NAV } from './core/models';
import { WorkflowService } from './core/workflow.service';
import { AdminPage } from './pages/admin';
import { CapturePage, EvidenceHistoryPage } from './pages/capture';
import { FinancePage } from './pages/finance';
import { InspectorPage } from './pages/inspector';
import { ManagerPage } from './pages/manager';
import { SiteEngineerPage } from './pages/site-engineer';
import { VendorPage } from './pages/vendor';

/** Sends each account to the first screen of its own menu, and blocks screens that belong to other roles. */
const home: CanActivateFn = () => {
  const router = inject(Router);
  return router.createUrlTree(['/', NAV[inject(WorkflowService).actor().role][0].path]);
};

const roleOnly: CanActivateFn = (route) => {
  const router = inject(Router);
  const nav = NAV[inject(WorkflowService).actor().role];
  return nav.some((n) => n.path === route.routeConfig?.path) || router.createUrlTree(['/', nav[0].path]);
};

const page = (path: string, component: Routes[number]['component']): Routes[number] => ({
  path,
  component,
  canActivate: [roleOnly],
  data: { view: path }, // bound to the page's `view` input
});

export const routes: Routes = [
  page('overview', ManagerPage),
  page('zones', ManagerPage),
  page('vendors', ManagerPage),
  page('work-plan', ManagerPage),
  page('reports', ManagerPage),
  page('my-jobs', VendorPage),
  page('field-dashboard', SiteEngineerPage),
  page('capture', CapturePage),
  page('evidence-history', EvidenceHistoryPage),
  page('review-queue', InspectorPage),
  page('review-history', InspectorPage),
  page('settlement-register', FinancePage),
  page('audit-history', FinancePage),
  page('projects', AdminPage),
  page('people-roles', AdminPage),
  page('membership-history', AdminPage),
  { path: '**', canActivate: [home], children: [] },
];
