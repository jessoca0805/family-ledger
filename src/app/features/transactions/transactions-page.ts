import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { LedgerStore } from '../../core/stores/ledger.store';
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
import { EmojiIcon } from '../../shared/components/emoji-icon';

@Component({
  selector: 'app-transactions-page',
  imports: [EmojiIcon, NgTemplateOutlet, PeriodSwitcher, Mascot, TwdPipe, TxRow, CsvImport, BookEditor],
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
          <app-emoji [icon]="b.icon" /> {{ b.name }}
          <span class="book-tab__edit" role="button" [class.book-tab__edit--off]="book() !== b.id"
            [attr.tabindex]="book() === b.id ? 0 : -1" [attr.aria-hidden]="book() !== b.id" [attr.aria-label]="'編輯帳本 ' + b.name"
            (click)="$event.stopPropagation(); editBook(b)" (keydown.enter)="$event.stopPropagation(); editBook(b)">✏️</span>
        </button>
      }
      <button type="button" class="book-tab book-tab--add" (click)="bookEdit.set({})" aria-label="新增帳本">＋<span class="book-tab__label"> 新增帳本</span></button>
    </nav>

    <div class="book-sheet">
    <div class="book-side">
    <section class="card summary-strip summary-strip--books">
      <div><small>收入</small><b class="income">{{ summary().income | twd }}</b></div>
      <div><small>支出</small><b class="money-neg">{{ summary().expense | twd }}</b></div>
      <div><small>結餘</small><b [class.income]="summary().balance > 0" [class.money-neg]="summary().balance < 0">{{ summary().balance | twd: true }}</b></div>
      @if (showBooks()) {
        <div class="book-split book-split--inline">
          <ng-container [ngTemplateOutlet]="bookTable" [ngTemplateOutletContext]="{ total: false }" />
        </div>
      } @else {
        <div class="book-split book-split--inline" aria-label="花在哪裡">
          <span class="book-split__title">花在哪裡</span>
          @if (catSplit().length) {
            <div class="book-split__bar" aria-hidden="true">
              @for (c of catSplit(); track c.id; let i = $index) {
                <i [style.width.%]="c.share" [style.background]="catColors[i]"></i>
              }
            </div>
            <div class="book-split__legend">
              @for (c of catSplit(); track c.id; let i = $index) {
                <span class="book-split__item"><i class="book-dot" [style.background]="catColors[i]"></i><app-emoji [icon]="c.icon" /> {{ c.name }} {{ c.amount | twd }}</span>
              }
            </div>
          } @else {
            <p class="muted small">這個月還沒有支出</p>
          }
        </div>
      }
    </section>

    @if (showBooks()) {
      <section class="card book-breakdown" aria-label="各帳本">
        <h3 class="book-breakdown__title">各帳本</h3>
        <ng-container [ngTemplateOutlet]="bookTable" [ngTemplateOutletContext]="{ total: true }" />
      </section>
    } @else {
      <section class="card book-breakdown" aria-label="花在哪裡">
        <h3 class="book-breakdown__title">花在哪裡 @if (catCount()) { <small>{{ catCount() }} 個分類</small> }</h3>
        @for (c of catSplit(); track c.id) {
          <div class="cat-bar">
            <span class="cat-bar__icon" aria-hidden="true"><app-emoji [icon]="c.icon" /></span>
            <span class="cat-bar__name">{{ c.name }}</span>
            <span class="cat-bar__track"><i [style.width.%]="c.width"></i></span>
            <span class="amt-expense">{{ c.amount | twd }}</span>
          </div>
        } @empty {
          <p class="muted small">這個月還沒有支出</p>
        }
      </section>
    }
    </div>

    <div class="book-main">
    @for (day of days(); track day.date) {
      <section class="card day-group">
        <header class="day-group__head">
          <span class="day-date">{{ day.date.slice(5).replace('-', '/') }}<small>（{{ weekday(day.date) }}）</small></span>
          <span class="day-total">支出 <span class="amt-expense">{{ day.expense | twd }}</span></span>
        </header>
        @for (tx of day.items; track tx.id) { <app-tx-row [tx]="tx" [showBook]="book() === 'all'" [attr.data-tx-id]="tx.id" [class.tx-flash]="flashId() === tx.id" /> }
      </section>
    } @empty {
      <div class="empty card">
        @if (book() !== 'all') {
          <span class="empty__icon" aria-hidden="true">@if (currentBook(); as cb) { <app-emoji [icon]="cb.icon" /> }</span>
          <p>「{{ currentBook()?.name }}」這個月還沒有帳</p>
        } @else {
          <app-mascot kind="piggy" [size]="88" label="存錢小豬" />
          <p>這個月還沒有紀錄</p>
        }
        <button type="button" class="btn btn--primary" (click)="ui.openTxEditor()">記第一筆</button>
      </div>
    }
    </div>
    </div>

    <!-- 各帳本對照表：收入、支出、結餘；點帳本名稱切到那本 -->
    <ng-template #bookTable let-total="total">
      <table class="book-table">
        <caption class="visually-hidden">各帳本本月收入、支出與結餘</caption>
        <thead>
          <tr><th scope="col">帳本</th><th scope="col">收入</th><th scope="col">支出</th><th scope="col">結餘</th></tr>
        </thead>
        <tbody>
          @for (x of bookSplit(); track x.book.id) {
            <tr>
              <th scope="row">
                <button type="button" class="book-table__name" (click)="selectBook(x.book.id)" [attr.aria-label]="'看「' + x.book.name + '」'">
                  <i class="book-dot" [style.background]="x.book.color"></i>{{ x.book.name }}
                </button>
              </th>
              <td [class.income]="x.income" [class.book-table__none]="!x.income">{{ num(x.income) }}</td>
              <td [class.money-neg]="x.expense" [class.book-table__none]="!x.expense">{{ num(x.expense) }}</td>
              <td [class.income]="x.balance > 0" [class.money-neg]="x.balance < 0">{{ signed(x.balance) }}</td>
            </tr>
          }
        </tbody>
        @if (total) {
          <tfoot>
            <tr>
              <th scope="row">合計</th>
              <td class="income">{{ num(summary().income) }}</td>
              <td [class.money-neg]="summary().expense">{{ num(summary().expense) }}</td>
              <td [class.income]="summary().balance > 0" [class.money-neg]="summary().balance < 0">{{ signed(summary().balance) }}</td>
            </tr>
          </tfoot>
        }
      </table>
    </ng-template>
  `,
})
export class TransactionsPage {
  protected readonly ledger = inject(LedgerStore);
  protected readonly ui = inject(UiService);

  protected readonly month = signal(currentMonth());
  /** 剛存好、要閃一下提示的那筆 */
  protected readonly flashId = signal('');
  private flashTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    // 記一筆存好後：跳到那筆的月份（和帳本），捲過去並閃一下
    const startSeq = this.ui.saved()?.seq ?? 0;
    effect(() => {
      const s = this.ui.saved();
      if (!s || s.seq <= startSeq) return;
      untracked(() => {
        this.month.set(s.date.slice(0, 7));
        const current = this.book();
        if (current !== 'all' && current !== s.bookId) this.ui.currentBook.set(s.bookId);
        this.flashId.set(s.id);
        clearTimeout(this.flashTimer);
        this.flashTimer = setTimeout(() => this.flashId.set(''), 1800);
        setTimeout(() => document.querySelector(`[data-tx-id="${s.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60);
      });
    });
  }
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
    const rows = this.ledger.books().map((book) => {
      const list = this.ledger.inBook(month, book.id);
      return {
        book,
        count: list.length,
        expense: list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
        income: list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
      };
    });
    return rows.map((r) => ({ ...r, balance: r.income - r.expense }));
  });

  /** 對照表的數字：0 顯示「—」 */
  protected num(n: number): string {
    return n ? n.toLocaleString('en-US') : '—';
  }

  /** 結餘：正數加 +、負數用 −、0 顯示 0 */
  protected signed(n: number): string {
    return n > 0 ? '+' + n.toLocaleString('en-US') : n < 0 ? '−' + (-n).toLocaleString('en-US') : '0';
  }

  /** 「全部」且有兩本以上時顯示各帳本；其他時候顯示這本帳的分類 */
  protected readonly showBooks = computed(() => this.book() === 'all' && this.bookSplit().length > 1);

  protected readonly catColors = ['#f6dfc6', '#dbe8f3', '#dcebc9', '#e6dcef', '#f3dfa6', '#f6d6cb', '#e2d8c6'];

  private readonly catTotals = computed(() => {
    const map = new Map<string, number>();
    for (const t of this.monthTx()) if (t.type === 'expense') map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  });
  protected readonly catCount = computed(() => this.catTotals().length);

  /** 本月支出分類，由大到小最多 6 個，其餘合成「其他」 */
  protected readonly catSplit = computed(() => {
    const all = this.catTotals();
    const top = all.slice(0, 6).map(([id, amount]) => {
      const c = categoryById(id);
      return { id, name: c.name, icon: c.icon, amount };
    });
    const rest = all.slice(6).reduce((s, [, v]) => s + v, 0);
    if (rest) top.push({ id: '__other', name: '其他', icon: '📦', amount: rest });
    const total = top.reduce((s, c) => s + c.amount, 0) || 1;
    const max = Math.max(...top.map((c) => c.amount), 1);
    return top.map((c) => ({ ...c, share: (c.amount / total) * 100, width: Math.max((c.amount / max) * 100, 3) }));
  });

  private pressTimer?: ReturnType<typeof setTimeout>;
  private pressed = false;

  private readonly monthTx = computed(() => this.ledger.inBook(this.ledger.inMonth(this.month()), this.book()));
  protected readonly summary = computed(() => this.ledger.summarize(this.monthTx()));

  protected readonly days = computed(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of this.monthTx()) map.set(tx.date, [...(map.get(tx.date) ?? []), tx]);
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
