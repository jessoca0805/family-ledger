import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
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

@Component({
  selector: 'app-transactions-page',
  imports: [PeriodSwitcher, Mascot, TwdPipe, TxRow, CsvImport, BookEditor],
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
      <div><small>支出</small><b class="expense">{{ summary().expense | twd }}</b></div>
      <div><small>結餘</small><b>{{ summary().balance | twd: true }}</b></div>
      @if (showBooks()) {
        <div class="book-split book-split--inline" aria-label="各帳本支出">
          <span class="book-split__title">各帳本</span>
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
                <span class="book-split__item"><i class="book-dot" [style.background]="catColors[i]"></i>{{ c.icon }} {{ c.name }} {{ c.amount | twd }}</span>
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
        <div class="book-split__bar" aria-hidden="true">
          @for (x of bookSplit(); track x.book.id) {
            <i [style.width.%]="x.share" [style.background]="x.book.color"></i>
          }
        </div>
        @for (x of bookSplit(); track x.book.id) {
          <button type="button" class="tx-row book-breakdown__row" (click)="selectBook(x.book.id)">
            <span class="tx-row__icon" [style.background]="x.book.color">{{ x.book.icon }}</span>
            <span class="tx-row__main">
              <span class="tx-row__title">{{ x.book.name }}</span>
              <span class="tx-row__meta">{{ x.count }} 筆</span>
            </span>
            <span class="amt-expense">{{ x.expense | twd }}</span>
          </button>
        }
      </section>
    } @else {
      <section class="card book-breakdown" aria-label="花在哪裡">
        <h3 class="book-breakdown__title">花在哪裡 @if (catCount()) { <small>{{ catCount() }} 個分類</small> }</h3>
        @for (c of catSplit(); track c.id) {
          <div class="cat-bar">
            <span class="cat-bar__icon" aria-hidden="true">{{ c.icon }}</span>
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
          <span class="empty__icon" aria-hidden="true">{{ currentBook()?.icon }}</span>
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
      };
    });
    const total = rows.reduce((s, r) => s + r.expense, 0) || 1;
    return rows.map((r) => ({ ...r, share: (r.expense / total) * 100 }));
  });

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
