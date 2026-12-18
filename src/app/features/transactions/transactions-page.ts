import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LedgerStore } from '../../core/stores/ledger.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { UiService } from '../../core/services/ui.service';
import { Transaction } from '../../core/models/ledger';
import { categoryById } from '../../core/data/categories';
import { currentMonth, weekdayLabel } from '../../core/utils/date';
import { PeriodSwitcher } from '../../shared/components/period-switcher';
import { Mascot } from '../../shared/components/mascot';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
import { TxRow } from './tx-row';
import { CsvImport } from './csv-import';

type TypeFilter = 'all' | 'expense' | 'income' | 'baby';

@Component({
  selector: 'app-transactions-page',
  imports: [FormsModule, PeriodSwitcher, Mascot, TwdPipe, TxRow, CsvImport],
  template: `
    <header class="page-head">
      <h1>記帳本</h1>
      <div class="page-head__actions">
        <button type="button" class="btn btn--ghost btn--small" (click)="importing.set(true)">📥 匯入 CSV</button>
        <app-period-switcher [(value)]="month" />
      </div>
    </header>

    @if (importing()) { <app-csv-import (closed)="importing.set(false)" /> }

    <section class="card summary-strip">
      <div><small>收入</small><b class="income">{{ summary().income | twd }}</b></div>
      <div><small>支出</small><b class="expense">{{ summary().expense | twd }}</b></div>
      <div><small>結餘</small><b>{{ summary().balance | twd: true }}</b></div>
    </section>

    <section class="filters">
      <div class="chip-row">
        @for (f of typeFilters; track f.id) {
          <button type="button" class="chip" [class.on]="typeFilter() === f.id" (click)="typeFilter.set(f.id)">{{ f.label }}</button>
        }
      </div>
      <div class="filters__row">
        <select [ngModel]="payerFilter()" (ngModelChange)="payerFilter.set($event)" aria-label="付款人">
          <option value="">所有人</option>
          @for (p of settings.payerOptions(); track p.id) { <option [value]="p.id">{{ p.label }}</option> }
        </select>
        <input type="search" placeholder="搜尋備註、分類…" [ngModel]="keyword()" (ngModelChange)="keyword.set($event)" />
      </div>
    </section>

    @for (day of days(); track day.date) {
      <section class="card day-group">
        <header class="day-group__head">
          <span class="day-date">{{ day.date.slice(5).replace('-', '/') }}<small>（{{ weekday(day.date) }}）</small></span>
          <span class="day-total">支出 <span class="amt-expense">{{ day.expense | twd }}</span></span>
        </header>
        @for (tx of day.items; track tx.id) { <app-tx-row [tx]="tx" /> }
      </section>
    } @empty {
      <div class="empty card">
        <app-mascot kind="piggy" [size]="88" label="存錢小豬" />
        <p>這個月還沒有符合的紀錄</p>
        <button type="button" class="btn btn--primary" (click)="ui.openTxEditor()">記第一筆</button>
      </div>
    }
  `,
})
export class TransactionsPage {
  protected readonly ledger = inject(LedgerStore);
  protected readonly settings = inject(SettingsStore);
  protected readonly ui = inject(UiService);

  protected readonly month = signal(currentMonth());
  protected readonly typeFilter = signal<TypeFilter>('all');
  protected readonly payerFilter = signal('');
  protected readonly keyword = signal('');
  protected readonly importing = signal(false);

  protected readonly typeFilters: { id: TypeFilter; label: string }[] = [
    { id: 'all', label: '全部' },
    { id: 'expense', label: '支出' },
    { id: 'income', label: '收入' },
    { id: 'baby', label: '🍼 寶寶' },
  ];

  private readonly monthTx = computed(() => this.ledger.inMonth(this.month()));
  protected readonly summary = computed(() => this.ledger.summarize(this.monthTx()));

  protected readonly filtered = computed(() => {
    const type = this.typeFilter();
    const payer = this.payerFilter();
    const kw = this.keyword().trim().toLowerCase();
    return this.monthTx().filter((tx) => {
      const cat = categoryById(tx.categoryId);
      if (type === 'baby' && !(cat.group === '寶寶' || tx.beneficiary === 'baby')) return false;
      if ((type === 'expense' || type === 'income') && tx.type !== type) return false;
      if (payer && tx.payer !== payer) return false;
      if (kw && !`${tx.note} ${cat.name}`.toLowerCase().includes(kw)) return false;
      return true;
    });
  });

  protected readonly days = computed(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of this.filtered()) map.set(tx.date, [...(map.get(tx.date) ?? []), tx]);
    return [...map.entries()].map(([date, items]) => ({
      date,
      items,
      expense: items.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
    }));
  });

  protected weekday(date: string): string {
    return weekdayLabel(date);
  }
}
