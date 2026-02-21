import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: 'overview', title: 'Operations Overview · GraphStream', loadComponent: () => import('./features/overview/overview.page').then((m) => m.OverviewPage) },
  { path: 'graph', title: 'Graph Explorer · GraphStream', loadComponent: () => import('./features/graph/graph.page').then((m) => m.GraphPage) },
  { path: 'routes', title: 'Route Explorer · GraphStream', loadComponent: () => import('./features/route/route.page').then((m) => m.RoutePage) },
  { path: 'live', title: 'Live Trips · GraphStream', loadComponent: () => import('./features/live/live.page').then((m) => m.LivePage) },
  { path: 'rankings', title: 'Rankings · GraphStream', loadComponent: () => import('./features/rankings/rankings.page').then((m) => m.RankingsPage) },
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  { path: '**', redirectTo: 'overview' },
];
