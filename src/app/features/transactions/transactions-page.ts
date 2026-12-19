import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LedgerStore } from '../../core/stores/ledger.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { UiService } from '../../core/services/ui.service';
import { Book, Transaction } from '../../core/models/ledger';
import { categoryById } from '../../core/data/categories';
import { currentMonth, weekdayLabel } from '../../core/utils/date';
import { PeriodSwitcher } from '../../shared/components/period-switcher';
import { Mascot } from '../../shared/components/mascot';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
import { TxRow } from './tx-row';
import { CsvImport } from './csv-import';
import { BookEditor } from './book-editor';

type TypeFilter = 'all' | 'expense' | 'income' | 'baby';

@Component({
  selector: 'app-transactions-page',
  imports: [FormsModule, PeriodSwitcher, Mascot, TwdPipe, TxRow, CsvImport, BookEditor],
  template: `
    <header class="page-head">
      <h1>記帳本</h1>
      <div class="page-head__actions">
        <button type="button" class="btn btn--ghost btn--small" (click)="importing.set(true)">📥 匯入 CSV</button>
        <app-period-switcher [(value)]="month" />
      </div>
    </header>

    @if (importing()) { <app-csv-import (closed)="importing.set(false)" /> }
    @if (bookEdit(); as e) {
      <app-book-editor [book]="e.book" (closed)="bookEdit.set(null)" (created)="selectBook($event.id)"
        (removed)="selectBook('all')" />
    }

    <nav class="book-tabs" role="tablist" aria-label="帳本">
      <button type="button" class="book-tab" role="tab" [class.on]="book() === 'all'" [attr.aria-selected]="book() === 'all'"
        (click)="selectBook('all')">📚 全部</button>
      @for (b of ledger.books(); track b.id) {
        <button type="button" class="book-tab" role="tab" [class.on]="book() === b.id" [attr.aria-selected]="book() === b.id"
          [style.--book-color]="b.color" (click)="selectBook(b.id)" (contextmenu)="$event.preventDefault(); editBook(b)"
          (pointerdown)="pressStart(b)" (pointerup)="pressEnd()" (pointerleave)="pressEnd()" (pointercancel)="pressEnd()">
          {{ b.icon }} {{ b.name }}
          @if (book() === b.id) {
            <span class="book-tab__edit" role="button" tabindex="0" [attr.aria-label]="'編輯帳本 ' + b.name"
              (click)="$event.stopPropagation(); editBook(b)" (keydown.enter)="$event.stopPropagation(); editBook(b)">✏️</span>
          }
        </button>
      }
      <button type="button" class="book-tab book-tab--add" (click)="bookEdit.set({})" aria-label="新增帳本">＋<span class="book-tab__label"> 新增帳本</span></button>
    </nav>

    <div class="book-sheet">
    <section class="card summary-strip" [class.summary-strip--books]="book() === 'all' && bookSplit().length > 1">
      <div><small>收入</small><b class="income">{{ summary().income | twd }}</b></div>
      <div><small>支出</small><b class="expense">{{ summary().expense | twd }}</b></div>
      <div><small>結餘</small><b>{{ summary().balance | twd: true }}</b></div>
      @if (book() === 'all' && bookSplit().length > 1) {
        <div class="book-split" aria-label="各帳本支出">
          <div class="book-split__bar" aria-hidden="true">
            @for (x of bookSplit(); track x.book.id) {
              <i [style.width.%]="x.share" [style.background]="x.book.color"></i>
            }
          </div>
          <div class="book-split__legend">
            @for (x of bookSplit(); track x.book.id) {
              <button type="button" class="book-split__item" (click)="selectBook(x.book.id)">
                <i class="book-dot" [style.background]="x.book.color"></i>{{ x.book.name }} {{ x.expense | twd }}
              </button>
            }
          </div>
        </div>
      }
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
        @for (tx of day.items; track tx.id) { <app-tx-row [tx]="tx" [showBook]="book() === 'all'" /> }
      </section>
    } @empty {
      <div class="empty card">
        @if (book() !== 'all') {
          <span class="empty__icon" aria-hidden="true">{{ currentBook()?.icon }}</span>
          <p>「{{ currentBook()?.name }}」這個月還沒有帳</p>
        } @else {
          <app-mascot kind="piggy" [size]="88" label="存錢小豬" />
          <p>這個月還沒有符合的紀錄</p>
        }
        <button type="button" class="btn btn--primary" (click)="ui.openTxEditor()">記第一筆</button>
      </div>
    }
    </div>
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
  protected readonly bookEdit = signal<{ book?: Book } | null>(null);

  /** 目前帳本；記住的帳本被刪掉時回到「全部」 */
  protected readonly book = computed(() => {
    const id = this.ui.currentBook();
    return id === 'all' || this.ledger.books().some((b) => b.id === id) ? id : 'all';
  });
  protected readonly currentBook = computed(() => this.ledger.books().find((b) => b.id === this.book()));

  /** 「全部」時各帳本本月支出 */
  protected readonly bookSplit = computed(() => {
    const month = this.ledger.inMonth(this.month());
    const rows = this.ledger.books().map((book) => ({
      book,
      expense: this.ledger.inBook(month, book.id).filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
    }));
    const total = rows.reduce((s, r) => s + r.expense, 0) || 1;
    return rows.map((r) => ({ ...r, share: (r.expense / total) * 100 }));
  });

  private pressTimer?: ReturnType<typeof setTimeout>;
  private pressed = false;

  protected readonly typeFilters: { id: TypeFilter; label: string }[] = [
    { id: 'all', label: '全部' },
    { id: 'expense', label: '支出' },
    { id: 'income', label: '收入' },
    { id: 'baby', label: '🍼 寶寶' },
  ];

  private readonly monthTx = computed(() => this.ledger.inBook(this.ledger.inMonth(this.month()), this.book()));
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

  protected selectBook(id: string): void {
    if (this.pressed) {
      this.pressed = false;
      return;
    }
    this.ui.currentBook.set(id);
  }

  protected editBook(book: Book): void {
    this.bookEdit.set({ book });
  }

  /** 長按分頁（手機）開啟編輯 */
  protected pressStart(book: Book): void {
    this.pressed = false;
    clearTimeout(this.pressTimer);
    this.pressTimer = setTimeout(() => {
      this.pressed = true;
      this.editBook(book);
    }, 550);
  }

  protected pressEnd(): void {
    clearTimeout(this.pressTimer);
  }

  protected weekday(date: string): string {
    return weekdayLabel(date);
  }
}
