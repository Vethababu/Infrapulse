import { Routes } from '@angular/router';
import { Overview } from './pages/overview/overview';
import { TaskList } from './pages/task-list/task-list';
import { EvidenceCapture } from './pages/evidence-capture/evidence-capture';
import { InspectorReview } from './pages/inspector-review/inspector-review';
import { EvidenceHistory } from './pages/evidence-history/evidence-history';

export const routes: Routes = [
  { path: '', redirectTo: 'overview', pathMatch: 'full' },
  { path: 'overview', component: Overview, title: 'InfraPulse, overview' },
  { path: 'tasks', component: TaskList, title: 'InfraPulse, my tasks' },
  { path: 'evidence/:id', component: EvidenceCapture, title: 'InfraPulse, capture evidence' },
  { path: 'review', component: InspectorReview, title: 'InfraPulse, review queue' },
  { path: 'history/:id', component: EvidenceHistory, title: 'InfraPulse, evidence history' },
  { path: '**', redirectTo: 'overview' },
];
