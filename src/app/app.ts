import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { UiService } from './core/services/ui.service';
import { SettingsStore } from './core/stores/settings.store';
import { Mascot } from './shared/components/mascot';
import { TransactionForm } from './features/transactions/transaction-form';

/** App shell：頂部導覽、頁面內容、全域「記一筆」按鈕與提示訊息 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Mascot, TransactionForm],
  template: `
    <div class="shell">
      <header class="topbar">
        <a routerLink="/home" class="brand">
          @if (settings().ledgerPhoto) {
            <img class="brand__photo" [src]="settings().ledgerPhoto" alt="" />
          } @else {
            <app-mascot kind="piggy" [size]="40" label="" />
          }
          <span class="brand__text">
            <b>{{ settings().ledgerName }}</b>
            <small>{{ settings().dadName }}・{{ settings().momName }}・{{ settings().babyName }}</small>
          </span>
        </a>
        <nav class="nav" aria-label="主選單">
          @for (item of nav; track item.path) {
            <a [routerLink]="item.path" routerLinkActive="on" class="nav__item">
              <span class="nav__icon" aria-hidden="true">{{ item.icon }}</span>
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>
      </header>

      <main class="content">
        <router-outlet />
      </main>

      <button type="button" class="fab" (click)="ui.openTxEditor()" aria-label="記一筆">＋</button>

      @if (ui.txEditor(); as state) {
        <app-transaction-form [state]="state" (closed)="ui.closeTxEditor()" />
      }
      @if (ui.toast()) {
        <div class="toast" role="status">{{ ui.toast() }}</div>
      }
    </div>
  `,
})
export class App {
  protected readonly ui = inject(UiService);
  protected readonly settings = inject(SettingsStore).settings;

  protected readonly nav = [
    { path: '/home', icon: '🏡', label: '首頁' },
    { path: '/transactions', icon: '📒', label: '記帳' },
    { path: '/childcare', icon: '🍼', label: '托育' },
    { path: '/reports', icon: '📊', label: '報表' },
    { path: '/settings', icon: '⚙️', label: '設定' },
  ];
}
