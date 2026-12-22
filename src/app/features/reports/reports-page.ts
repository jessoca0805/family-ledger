import { Component, computed, inject, signal } from '@angular/core';
import { LedgerStore } from '../../core/stores/ledger.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { currentMonth, dayInMonth, monthLabel, monthOf, todayStr } from '../../core/utils/date';
import { PeriodSwitcher } from '../../shared/components/period-switcher';
import { HBarList } from '../../shared/components/hbar-list';
import { Mascot } from '../../shared/components/mascot';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
import { cutOptions, YearMode, YearWindow } from './year-compare';
import { YearsReport } from './years-report';
import { EmojiIcon } from '../../shared/components/emoji-icon';

type ReportView = 'month' | 'year' | 'span';
const VIEWS: { id: ReportView; label: string }[] = [
  { id: 'month', label: '月' },
  { id: 'year', label: '年' },
  { id: 'span', label: '跨年' },
];
const RANGES = [
  { id: 3, label: '近 3 年' },
  { id: 5, label: '近 5 年' },
  { id: 0, label: '全部' },
];
const MODES: { id: YearMode; label: string }[] = [
  { id: 'full', label: '全年' },
  { id: 'ytd', label: '同期' },
];

interface Bar {
  key: string;
  label: string;
  /** 軸上是否顯示標籤（月檢視時只標 1、5、10…，避免擠在一起） */
  showLabel: boolean;
  title: string;
  income: number;
  expense: number;
  baby: number;
}

@Component({
  selector: 'app-reports-page',
  imports: [EmojiIcon, PeriodSwitcher, HBarList, Mascot, TwdPipe, YearsReport],
  template: `
    <header class="page-head report-head">
      <h1>報表</h1>
      <div class="segmented report-views" role="group" aria-label="報表範圍">
        @for (v of views; track v.id) {
          <button type="button" [class.on]="view() === v.id" [attr.aria-pressed]="view() === v.id" (click)="view.set(v.id)">{{ v.label }}</button>
        }
      </div>
    </header>

    <!-- 第二排永遠在同一個位置：月、年是 ‹ › 切換；跨年是比較幾年、全年／同期 -->
    <div class="report-period">
      <div class="report-period__bar">
        @if (view() === 'month') {
          <app-period-switcher mode="month" [(value)]="month" />
        } @else if (view() === 'year') {
          <app-period-switcher mode="year" [(value)]="year" />
        } @else {
          <div class="report-period__group" role="group" aria-label="比較幾年">
            @for (r of ranges; track r.id) {
              <button type="button" [class.on]="range() === r.id" [attr.aria-pressed]="range() === r.id" (click)="range.set(r.id)">{{ r.label }}</button>
            }
          </div>
          <span class="report-period__sep" aria-hidden="true"></span>
          <div class="report-period__group" role="group" aria-label="比較方式">
            @for (m of modes; track m.id) {
              <button type="button" [class.on]="mode() === m.id" [attr.aria-pressed]="mode() === m.id" (click)="mode.set(m.id)">{{ m.label }}</button>
            }
          </div>
          @if (mode() === 'ytd' && cuts().length > 1) {
            <label class="report-period__cut">算到
              <select [value]="cutId()" (change)="cutId.set($any($event.target).value)" aria-label="每年都算到哪一天">
                @for (c of cuts(); track c.id) { <option [value]="c.id" [selected]="c.id === cutId()">{{ c.label }}</option> }
              </select>
            </label>
          }
        }
      </div>
      <p class="report-period__range">顯示：{{ rangeText() }}</p>
    </div>

    @if (ledger.books().length > 1) {
      <div class="chip-row report-books" role="radiogroup" aria-label="看哪本帳本">
        <button type="button" class="chip" role="radio" [class.on]="book() === 'all'" [attr.aria-checked]="book() === 'all'" (click)="book.set('all')">📚 全部</button>
        @for (b of ledger.books(); track b.id) {
          <button type="button" class="chip" role="radio" [class.on]="book() === b.id" [attr.aria-checked]="book() === b.id"
            [style.--book-color]="b.color" (click)="book.set(b.id)"><app-emoji [icon]="b.icon" /> {{ b.name }}</button>
        }
      </div>
    }

    @if (view() === 'span') {
      <app-years-report [list]="bookTx()" [window]="yearWindow()" [range]="range()" [today]="today" [cutShort]="cut().short" />
    } @else {
    <section class="stat-grid">
      <article class="stat card tone-mint"><small>{{ unit() }}收入</small><b>{{ summary().income | twd }}</b></article>
      <article class="stat card tone-peach"><small>{{ unit() }}支出</small><b>{{ summary().expense | twd }}</b></article>
      <article class="stat card tone-sky"><small>{{ unit() }}結餘</small><b>{{ summary().balance | twd: true }}</b>
        <span class="stat__note">儲蓄率 {{ savingRate() }}%</span></article>
      <article class="stat card tone-pink"><small>🍼 寶寶{{ unit() }}花費</small><b>{{ summary().babyExpense | twd }}</b>
        @if (view() === 'year') {
          <span class="stat__note">平均每月 {{ babyAvg() | twd }}</span>
        } @else {
          <span class="stat__note">佔支出 {{ babyShare() }}%</span>
        }</article>
    </section>

    <section class="card viz">
      <header class="card__head">
        <h3>{{ view() === 'month' ? '每日收支' : '每月收支' }}</h3>
        <button type="button" class="chip chip--small" (click)="showTable.set(!showTable())">
          {{ showTable() ? '📊 看圖表' : '📋 看表格' }}
        </button>
      </header>
      @if (!showTable()) {
        <div class="legend" aria-hidden="true">
          <span><i class="swatch swatch--income"></i>收入</span>
          <span><i class="swatch swatch--expense"></i>支出</span>
        </div>
        <div class="colchart" [class.colchart--dense]="view() === 'month'" role="img" [attr.aria-label]="periodLabel() + (view() === 'month' ? '每日' : '每月') + '收入與支出長條圖，詳細數字請切換表格'">
          <div class="colchart__grid">
            @for (t of ticks(); track t) {
              <div class="colchart__tick" [style.bottom.%]="(t / scaleMax()) * 100"><span>{{ short(t) }}</span></div>
            }
          </div>
          <div class="colchart__cols" [style.grid-template-columns]="'repeat(' + bars().length + ', 1fr)'">
            @for (m of bars(); track m.key; let i = $index) {
              <div class="colchart__col" tabindex="0" [class.tip-left]="i < bars().length / 2" [class.tip-right]="i >= bars().length / 2">
                <div class="colchart__bars">
                  <span class="bar bar--income" [style.height.%]="(m.income / scaleMax()) * 100"></span>
                  <span class="bar bar--expense" [style.height.%]="(m.expense / scaleMax()) * 100"></span>
                </div>
                @if (m.showLabel) { <span class="colchart__label">{{ m.label }}</span> }
                <span class="tooltip" role="tooltip">
                  <b>{{ m.title }}</b><br />
                  <i class="swatch swatch--income"></i>收入 {{ m.income | twd }}<br />
                  <i class="swatch swatch--expense"></i>支出 {{ m.expense | twd }}<br />
                  結餘 {{ m.income - m.expense | twd: true }}
                </span>
              </div>
            }
          </div>
        </div>
      } @else {
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>{{ view() === 'month' ? '日期' : '月份' }}</th><th>收入</th><th>支出</th><th>結餘</th><th>寶寶花費</th></tr></thead>
            <tbody>
              @for (m of tableRows(); track m.key) {
                <tr>
                  <td>{{ m.title }}</td><td>{{ m.income | twd }}</td><td>{{ m.expense | twd }}</td>
                  <td>{{ m.income - m.expense | twd: true }}</td><td>{{ m.baby | twd }}</td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="muted">這段期間還沒有紀錄</td></tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>

    @if (book() === 'all' && bookRows().length > 1) {
      <section class="card">
        <header class="card__head"><h3>{{ periodLabel() }}各帳本支出</h3></header>
        <app-hbar-list [rows]="bookRows()" [caption]="periodLabel() + '各帳本支出'" />
      </section>
    }

    <div class="two-col">
      <section class="card">
        <header class="card__head"><h3>{{ periodLabel() }}支出分類</h3></header>
        @if (catRows().length) {
          <app-hbar-list [rows]="catRows()" [limit]="10" [caption]="periodLabel() + '支出分類'" />
        } @else { <p class="muted">{{ view() === 'month' ? '這個月' : '這一年' }}還沒有支出紀錄</p> }
      </section>

      <section class="card settle">
        <header class="card__head">
          <h3>爸媽分攤結算</h3>
        </header>
        @if (view() === 'year') {
          <app-period-switcher [(value)]="settleMonth" />
        } @else {
          <p class="settle__month">{{ monthLabel(month()) }}</p>
        }
        <p class="muted small">計算「全家」與「寶寶」的開銷中，爸媽各自掏腰包的部分；共同帳戶支付的不列入。約定比例 {{ s().dadName }} {{ s().dadShareRatio }}% ： {{ s().momName }} {{ 100 - s().dadShareRatio }}%</p>
        <div class="settle__people">
          <div class="settle__person">
            <app-mascot kind="dad" [size]="48" [label]="s().dadName" [photo]="s().dadPhoto" />
            <small>{{ s().dadName }}已付</small><b>{{ split().dadPaid | twd }}</b>
            <small class="muted">應負擔 {{ split().dadShould | twd }}</small>
          </div>
          <div class="settle__person">
            <app-mascot kind="mom" [size]="48" [label]="s().momName" [photo]="s().momPhoto" />
            <small>{{ s().momName }}已付</small><b>{{ split().momPaid | twd }}</b>
            <small class="muted">應負擔 {{ split().momShould | twd }}</small>
          </div>
        </div>
        <p class="settle__result">
          @if (split().diff === 0) {
            剛剛好，不用互相轉帳 💕
          } @else if (split().diff > 0) {
            {{ s().momName }}要給{{ s().dadName }} <b>{{ split().diff | twd }}</b>
          } @else {
            {{ s().dadName }}要給{{ s().momName }} <b>{{ -split().diff | twd }}</b>
          }
        </p>
        <p class="muted small">共同帳戶當月支出 {{ split().sharedAccount | twd }}</p>
      </section>
    </div>
    }
  `,
})
export class ReportsPage {
  protected readonly ledger = inject(LedgerStore);
  private readonly settings = inject(SettingsStore);

  protected readonly s = this.settings.settings;
  protected readonly monthLabel = monthLabel;
  protected readonly views = VIEWS;
  protected readonly ranges = RANGES;
  protected readonly modes = MODES;
  protected readonly view = signal<ReportView>('month');
  /** 'all' = 全部帳本 */
  protected readonly book = signal('all');

  /** 跨年：比較幾年（0 = 全部）、全年／同期、同期算到哪一天 */
  protected readonly today = todayStr();
  protected readonly range = signal(0);
  protected readonly mode = signal<YearMode>('full');
  protected readonly cuts = computed(() => cutOptions(this.today));
  protected readonly cutId = signal('today');
  protected readonly cut = computed(() => this.cuts().find((c) => c.id === this.cutId()) ?? this.cuts()[0]);
  protected readonly yearWindow = computed<YearWindow>(() => ({ mode: this.mode(), cut: this.cut().cut }));
  protected readonly bookTx = computed(() => this.ledger.inBook(this.ledger.transactions(), this.book()));

  /** 第二排下面的小字：現在顯示的是哪一段時間 */
  protected readonly rangeText = computed(() => {
    const t = this.today;
    const endOf = (month: string) => (month === monthOf(t) ? t : dayInMonth(month, 31));
    const slash = (d: string) => `${Number(d.slice(0, 4))}/${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
    if (this.view() === 'month') return `${slash(`${this.month()}-01`)}–${slash(endOf(this.month())).slice(5)}`;
    if (this.view() === 'year') {
      const y = this.year();
      return `${y}/1/1–${y === t.slice(0, 4) ? slash(t).slice(5) : '12/31'}`;
    }
    const years = [...new Set(this.bookTx().map((x) => Number(x.date.slice(0, 4))))].sort((a, b) => b - a);
    if (!years.length) return '還沒有紀錄';
    const shown = this.range() ? years.slice(0, this.range()) : years;
    const span = shown.length > 1 ? `${shown[shown.length - 1]}–${shown[0]}，共 ${shown.length} 年` : `${shown[0]} 年`;
    return this.mode() === 'ytd' ? `${span}，每年都只算 ${this.cut().short}` : span;
  });

  /** 「全部」時比較各帳本支出 */
  protected readonly bookRows = computed(() => {
    const tx = this.view() === 'month' ? this.ledger.inMonth(this.month()) : this.ledger.inYear(Number(this.year()));
    return this.ledger.books().map((b) => ({
      icon: b.icon,
      label: b.name,
      amount: this.ledger.inBook(tx, b.id).filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0),
    }));
  });
  protected readonly month = signal(currentMonth());
  protected readonly year = signal(currentMonth().slice(0, 4));
  protected readonly settleMonth = signal(currentMonth());
  protected readonly showTable = signal(false);

  protected readonly unit = computed(() => (this.view() === 'month' ? '本月' : '全年'));
  protected readonly periodLabel = computed(() =>
    this.view() === 'month' ? monthLabel(this.month()) : `${this.year()} 年`,
  );

  private readonly periodTx = computed(() =>
    this.ledger.inBook(
      this.view() === 'month' ? this.ledger.inMonth(this.month()) : this.ledger.inYear(Number(this.year())),
      this.book(),
    ),
  );
  protected readonly summary = computed(() => this.ledger.summarize(this.periodTx()));

  protected readonly savingRate = computed(() => {
    const { income, balance } = this.summary();
    return income ? Math.round((balance / income) * 100) : 0;
  });

  protected readonly babyShare = computed(() => {
    const { expense, babyExpense } = this.summary();
    return expense ? Math.round((babyExpense / expense) * 100) : 0;
  });

  private readonly monthBars = computed<Bar[]>(() => {
    const tx = this.ledger.inBook(this.ledger.inYear(Number(this.year())), this.book());
    return Array.from({ length: 12 }, (_, i) => {
      const key = `${this.year()}-${String(i + 1).padStart(2, '0')}`;
      const sum = this.ledger.summarize(tx.filter((t) => monthOf(t.date) === key));
      return {
        key, label: `${i + 1}月`, showLabel: true, title: `${i + 1} 月`,
        income: sum.income, expense: sum.expense, baby: sum.babyExpense,
      };
    });
  });

  private readonly dayBars = computed<Bar[]>(() => {
    const month = this.month();
    const last = Number(dayInMonth(month, 31).slice(8));
    const tx = this.periodTx();
    return Array.from({ length: last }, (_, i) => {
      const key = dayInMonth(month, i + 1);
      const sum = this.ledger.summarize(tx.filter((t) => t.date === key));
      const d = i + 1;
      return {
        key, label: String(d), showLabel: d === 1 || d % 5 === 0, title: `${Number(month.slice(5))}/${d}`,
        income: sum.income, expense: sum.expense, baby: sum.babyExpense,
      };
    });
  });

  protected readonly bars = computed(() => (this.view() === 'month' ? this.dayBars() : this.monthBars()));
  /** 月檢視的表格只列有紀錄的日子 */
  protected readonly tableRows = computed(() =>
    this.view() === 'month' ? this.dayBars().filter((d) => d.income || d.expense) : this.monthBars(),
  );

  protected readonly babyAvg = computed(() => {
    const active = this.monthBars().filter((m) => m.income || m.expense);
    return active.length ? this.summary().babyExpense / active.length : 0;
  });

  /** 取一個好讀的刻度上限：1/2/5 × 10^n */
  protected readonly scaleMax = computed(() => {
    const max = Math.max(...this.bars().flatMap((m) => [m.income, m.expense]), 1);
    const pow = 10 ** Math.floor(Math.log10(max));
    const step = [1, 2, 5, 10].find((f) => f * pow >= max) ?? 10;
    return step * pow;
  });
  protected readonly ticks = computed(() => [0, 0.5, 1].map((f) => this.scaleMax() * f));

  protected readonly catRows = computed(() =>
    this.summary().expenseByCategory.map((c) => ({
      icon: c.category.icon,
      label: c.category.name,
      amount: c.amount,
    })),
  );

  protected readonly split = computed(() => {
    const list = this.ledger
      .inBook(this.ledger.inMonth(this.view() === 'month' ? this.month() : this.settleMonth()), this.book())
      .filter((t) => t.type === 'expense' && (t.beneficiary === 'family' || t.beneficiary === 'baby'));
    const dadPaid = list.filter((t) => t.payer === 'dad').reduce((s, t) => s + t.amount, 0);
    const momPaid = list.filter((t) => t.payer === 'mom').reduce((s, t) => s + t.amount, 0);
    const sharedAccount = list.filter((t) => t.payer === 'shared').reduce((s, t) => s + t.amount, 0);
    const total = dadPaid + momPaid;
    const dadShould = Math.round((total * this.s().dadShareRatio) / 100);
    return {
      dadPaid,
      momPaid,
      sharedAccount,
      dadShould,
      momShould: total - dadShould,
      diff: dadPaid - dadShould,
    };
  });

  protected short(n: number): string {
    if (n >= 10000) return `${Math.round((n / 10000) * 10) / 10}萬`;
    return n >= 1000 ? `${Math.round(n / 1000)}千` : String(n);
  }
}
