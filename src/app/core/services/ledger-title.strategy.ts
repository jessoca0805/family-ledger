import { effect, inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { SettingsStore } from '../stores/settings.store';

/**
 * 分頁標題＝「頁面名稱・家計簿名稱」，例如「記帳本・阿明家的小金庫」。
 * 路由只寫頁面名稱；家計簿名稱改了會立即反映。
 */
@Injectable({ providedIn: 'root' })
export class LedgerTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly settings = inject(SettingsStore).settings;
  private readonly page = signal<string | undefined>(undefined);

  constructor() {
    super();
    effect(() => {
      const ledger = this.settings().ledgerName;
      const page = this.page();
      this.title.setTitle(page ? `${page}・${ledger}` : ledger);
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.page.set(this.buildTitle(snapshot));
  }
}
