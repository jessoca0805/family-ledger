import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },
  {
    path: 'home',
    title: '首頁・小家庭家計簿',
    loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
  },
  {
    path: 'transactions',
    title: '記帳本・小家庭家計簿',
    loadComponent: () =>
      import('./features/transactions/transactions-page').then((m) => m.TransactionsPage),
  },
  {
    path: 'childcare',
    title: '托育・小家庭家計簿',
    loadComponent: () =>
      import('./features/childcare/childcare-page').then((m) => m.ChildcarePage),
  },
  {
    path: 'reports',
    title: '報表・小家庭家計簿',
    loadComponent: () => import('./features/reports/reports-page').then((m) => m.ReportsPage),
  },
  {
    path: 'settings',
    title: '設定・小家庭家計簿',
    loadComponent: () => import('./features/settings/settings-page').then((m) => m.SettingsPage),
  },
  { path: '**', redirectTo: 'home' },
];
