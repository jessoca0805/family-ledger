import { Component, computed, DestroyRef, inject } from '@angular/core';
import { installImeEnterGuard } from './core/utils/ime-guard';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { IssuesStore } from './core/stores/issues.store';
import { IssuePage } from './core/models/issue';
import { IssueForm } from './features/issues/issue-form';
import { UiService } from './core/services/ui.service';
import { SettingsStore } from './core/stores/settings.store';
import { SyncService } from './core/sync/sync.service';
import { Mascot } from './shared/components/mascot';
import { TransactionForm } from './features/transactions/transaction-form';

/** App shell：頂部導覽、頁面內容、全域「記一筆」按鈕與提示訊息 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Mascot, TransactionForm, IssueForm],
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
            <small>
              {{ settings().dadName }}・{{ settings().momName }}・{{ settings().babyName }}
              @if (syncIcon(); as icon) {
                <span class="brand__sync" [attr.title]="icon.label" [attr.aria-label]="icon.label">{{ icon.emoji }}</span>
              }
            </small>
          </span>
        </a>
        <nav class="nav" aria-label="主選單">
          @for (item of nav; track item.path) {
            <a [routerLink]="item.path" routerLinkActive="on" class="nav__item">
              <span class="nav__icon" aria-hidden="true">{{ item.icon }}</span>
              <span>{{ item.label }}</span>
              @if (item.path === '/issues' && issues.openCount()) {
                <span class="nav__badge" [attr.aria-label]="issues.openCount() + ' 個還沒處理'">{{ issues.openCount() }}</span>
              }
            </a>
          }
        </nav>
        <button type="button" class="bug-btn" (click)="reportIssue()" title="測試時看到問題，按這裡記下來">
          <span aria-hidden="true">🐞</span><span class="bug-btn__label">回報問題</span>
        </button>
      </header>

      <main class="content">
        <router-outlet />
      </main>

      <button type="button" class="fab" (click)="ui.openTxEditor()" aria-label="記一筆">＋</button>

      @if (ui.txEditor(); as state) {
        <app-transaction-form [state]="state" (closed)="ui.closeTxEditor()" />
      }
      @if (ui.issueEditor(); as state) {
        <app-issue-form [state]="state" (closed)="ui.closeIssueEditor()" />
      }
      @if (ui.toast()) {
        <div class="toast" role="status">
          {{ ui.toast() }}
          @for (a of ui.toastActions(); track a.label) {
            <button type="button" class="toast__action" (click)="a.run(); ui.toastActions().length && ui.dismissToast()">{{ a.label }}</button>
          }
        </div>
      }
    </div>
  `,
})
export class App {
  protected readonly ui = inject(UiService);
  protected readonly settings = inject(SettingsStore).settings;
  private readonly sync = inject(SyncService);
  private readonly router = inject(Router);
  /** 在 App 就建立，讓問題與待辦一開始就同步，導覽列也有數字 */
  protected readonly issues = inject(IssuesStore);

  constructor() {
    // 中文輸入法按 Enter 選字時，不要被當成「送出」（例如直接建立帳本）
    inject(DestroyRef).onDestroy(installImeEnterGuard());
  }

  /** 從哪一頁按 🐞，就預先選好那一頁 */
  protected reportIssue(): void {
    const path = this.router.url.split(/[?#]/)[0].slice(1);
    const pages: IssuePage[] = ['home', 'transactions', 'childcare', 'reports', 'settings'];
    this.ui.openIssueEditor({ page: pages.find((p) => p === path) ?? '' });
  }

  /** 左上角的小雲朵：讓爸媽一眼知道有沒有同步到；沒設定雲端時不顯示 */
  protected readonly syncIcon = computed(() => {
    switch (this.sync.status()) {
      case 'synced': return { emoji: '☁️', label: '已同步' };
      case 'connecting': return { emoji: '⏳', label: '同步連線中' };
      case 'offline': return { emoji: '📴', label: '離線中，連上網後會自動同步' };
      case 'signed-out': return { emoji: '🔒', label: '尚未登入，到設定頁登入即可同步' };
      case 'denied':
      case 'error': return { emoji: '⚠️', label: '同步出錯，請到設定頁查看' };
      default: return null;
    }
  });

  protected readonly nav = [
    { path: '/home', icon: '🏡', label: '首頁' },
    { path: '/transactions', icon: '📒', label: '記帳' },
    { path: '/childcare', icon: '🍼', label: '托育' },
    { path: '/reports', icon: '📊', label: '報表' },
    { path: '/issues', icon: '🐞', label: '回報' },
    { path: '/settings', icon: '⚙️', label: '設定' },
  ];
}
