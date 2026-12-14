import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'ShortyLinks · Shorten',
    loadComponent: () => import('./pages/shorten/shorten').then((m) => m.ShortenPage),
  },
  {
    path: 'links',
    title: 'ShortyLinks · My Links',
    loadComponent: () => import('./pages/my-links/my-links').then((m) => m.MyLinksPage),
  },
  {
    path: 'lookup',
    title: 'ShortyLinks · Lookup',
    loadComponent: () => import('./pages/lookup/lookup').then((m) => m.LookupPage),
  },
  {
    path: 'analytics/:code',
    title: 'ShortyLinks · Analytics',
    loadComponent: () => import('./pages/analytics/analytics').then((m) => m.AnalyticsPage),
  },
  { path: '**', redirectTo: '' },
];
