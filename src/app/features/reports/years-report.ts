import { Component, computed, input, linkedSignal, signal } from '@angular/core';
import { EmojiIcon } from '../../shared/components/emoji-icon';
import { Transaction } from '../../core/models/ledger';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
import {
  compareCategories,
  monthlySeries,
  pctText,
  YearMetric,
  YearRow,
  YearWindow,
  yearRows,
} from './year-compare';

const twd = new TwdPipe();
const METRICS: { id: YearMetric; label: string }[] = [
  { id: 'expense', label: '支出' },
  { id: 'income', label: '收入' },
  { id: 'balance', label: '結餘' },
];
/** 每年長條圖的高度（px） */
const BAR_H = 220;
/** 每月對照圖：高度與上下留白（px） */
const OV_H = 220;
const OV_TOP = 14;
const OV_BOTTOM = 10;

/** 報表「跨年」：一次看好幾年，比較每年花多少、哪個分類漲最多 */
@Component({
  selector: 'app-years-report',
  imports: [EmojiIcon, TwdPipe],
  template: `
    @if (!rows().length) {
      <section class="card"><p class="muted">這段期間還沒有紀錄，記幾筆帳之後就能比較每一年。</p></section>
    } @else {
      <section class="stat-grid">
        <article class="stat card tone-peach">
          <small>{{ latest().year }} 年{{ ytd() ? ' ' + cutShort() + ' ' : '' }}支出</small>
          <b>{{ latest().expense | twd }}</b>
          <span class="stat__note">
            @if (latest().yoy === null) { 還沒有前一年可以比 }
            @else {
              {{ ytd() ? '比 ' + (latest().year - 1) + ' 年同期' : '比 ' + (latest().year - 1) + ' 年月平均' }}
              <b [class.yc-up]="latest().yoy! > 0" [class.yc-down]="latest().yoy! < 0">{{ changeText(latest().yoy!) }}</b>
            }
          </span>
        </article>
        <article class="stat card tone-butter">
          <small>平均每年{{ ytd() ? '同期' : '' }}支出</small>
          <b>{{ avgExpense() | twd }}</b>
          <span class="stat__note">{{ completeRows().length ? '算 ' + completeRows().length + ' 個完整年份' : '還沒有完整的一年' }}</span>
        </article>
        <article class="stat card tone-pink">
          <small>花最多的一年</small>
          <b>{{ maxRow().year }} 年</b>
          <span class="stat__note">{{ maxRow().expense | twd }}</span>
        </article>
        <article class="stat card tone-mint">
          <small>存最多的一年</small>
          @if (bestRow(); as r) {
            <b>{{ r.year }} 年</b>
            <span class="stat__note">結餘 {{ r.balance | twd: true }}</span>
          } @else {
            <b>—</b><span class="stat__note">這段期間沒有結餘</span>
          }
        </article>
      </section>

      <section class="card">
        <header class="card__head">
          <h3>每年{{ ytd() ? '同期' : '' }}{{ metricLabel() }}</h3>
          <div class="segmented yc-metric" role="group" aria-label="看哪個數字">
            @for (m of metrics; track m.id) {
              <button type="button" [class.on]="metric() === m.id" [attr.aria-pressed]="metric() === m.id" (click)="metric.set(m.id)">{{ m.label }}</button>
            }
          </div>
        </header>
        <div class="ychart" [style.--zero.px]="yearBars().zero">
          @for (b of yearBars().bars; track b.year) {
            <button type="button" class="ychart__col" [class.on]="b.year === yearB()" [attr.aria-pressed]="b.year === yearB()"
              [attr.aria-label]="b.aria" (click)="pickYear(b.year)">
              <span class="ychart__value" [style.top.px]="b.labelTop">{{ b.text }}</span>
              <span class="ychart__bar" [class.neg]="b.value < 0" [attr.data-metric]="metric()"
                [style.top.px]="b.top" [style.height.px]="b.h"></span>
              <span class="ychart__year">{{ b.year }}@if (b.part) {<small>{{ b.part }}</small>}</span>
            </button>
          }
        </div>
        <p class="muted small">點長條或年份，下面的每月對照和分類比較就會換成那一年跟前一年比。</p>
      </section>

      <section class="card">
        <header class="card__head yc-head">
          <h3>每月{{ metricLabel() }}對照：{{ yearB() }} vs {{ yearA() }}</h3>
          <div class="legend" aria-hidden="true">
            <span><i class="yc-line"></i>{{ yearB() }} 年</span>
            @if (yearA() !== yearB()) { <span><i class="yc-line yc-line--dash"></i>{{ yearA() }} 年</span> }
          </div>
        </header>
        <div class="ovchart">
          <svg aria-hidden="true" [attr.viewBox]="'0 0 1000 ' + ovH" preserveAspectRatio="none">
            <line x1="0" x2="1000" [attr.y1]="overlay().zero" [attr.y2]="overlay().zero" class="ovchart__zero" />
            @if (yearA() !== yearB()) { <polyline [attr.points]="overlay().aPts" class="ovchart__a" /> }
            <polyline [attr.points]="overlay().bPts" class="ovchart__b" />
          </svg>
          <div class="ovchart__cols" [style.grid-template-columns]="'repeat(' + overlay().cols.length + ', 1fr)'">
            @for (c of overlay().cols; track c.i) {
              <button type="button" class="ovchart__col" [class.on]="c.i === hoverMonth()" [attr.aria-label]="c.aria"
                (mouseenter)="hover.set(c.i)" (focus)="hover.set(c.i)" (click)="hover.set(c.i)">
                @if (c.aTop !== null && yearA() !== yearB()) { <span class="ovchart__dot ovchart__dot--a" [style.top.px]="c.aTop"></span> }
                @if (c.bTop !== null) { <span class="ovchart__dot ovchart__dot--b" [style.top.px]="c.bTop"></span> }
                <span class="ovchart__label">{{ c.i + 1 }}<span class="ovchart__m">月</span></span>
              </button>
            }
          </div>
        </div>
        <p class="ovchart__readout" aria-live="polite">{{ readout() }}</p>
      </section>

      <section class="card">
        <header class="card__head yc-head">
          <h3>逐年總覽{{ ytd() ? '（每年 ' + cutShort() + '）' : '' }}</h3>
          <span class="muted small">{{ ytd() ? '每一年都只算 ' + cutShort() + '，年增減就是跟前一年同期比' : '年增減用月平均比，不滿一年的也能公平比' }}</span>
        </header>
        <div class="table-wrap">
          <table class="data-table yc-table">
            <thead>
              <tr><th>年份</th><th>支出</th><th>收入</th><th>結餘</th><th>月平均支出</th><th>年增減</th><th>花最多的月份</th><th>筆數</th></tr>
            </thead>
            <tbody>
              @for (r of shownRows(); track r.year) {
                <tr [class.on]="r.year === yearB()">
                  <td><button type="button" class="yc-year" [attr.aria-pressed]="r.year === yearB()" (click)="pickYear(r.year)">{{ r.year }}</button>
                    @if (partOf(r)) { <small class="muted"> {{ partOf(r) }}</small> }</td>
                  <td>{{ r.expense | twd }}</td>
                  <td>{{ r.income ? (r.income | twd) : '—' }}</td>
                  <td [class.yc-good]="r.balance >= 0" [class.yc-up]="r.balance < 0">{{ r.balance | twd: true }}</td>
                  <td>{{ r.avgExpense | twd }}</td>
                  <td [class.yc-up]="(r.yoy ?? 0) > 0" [class.yc-down]="(r.yoy ?? 0) < 0">{{ r.yoy === null ? '—' : pct(r.yoy) }}</td>
                  <td>{{ r.peakMonth ? r.peakMonth + ' 月 ' + (r.peakAmount | twd) : '—' }}</td>
                  <td>{{ r.count }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <header class="card__head yc-cat-head">
          <h3>分類比較：{{ yearA() }} → {{ yearB() }}{{ ytd() ? '（每年 ' + cutShort() + '）' : '' }}</h3>
          <div class="yc-picks">
            <label>從
              <select [value]="yearA()" (change)="yearA.set(+$any($event.target).value)" aria-label="比較的年份">
                @for (r of rows(); track r.year) { <option [value]="r.year" [selected]="r.year === yearA()">{{ r.year }}</option> }
              </select>
            </label>
            <label>到
              <select [value]="yearB()" (change)="yearB.set(+$any($event.target).value)" aria-label="要看的年份">
                @for (r of rows(); track r.year) { <option [value]="r.year" [selected]="r.year === yearB()">{{ r.year }}</option> }
              </select>
            </label>
          </div>
        </header>
        @if (cats().length) {
          <div class="table-wrap">
            <table class="data-table yc-table">
              <thead><tr><th>分類</th><th>{{ yearA() }} 年</th><th>{{ yearB() }} 年</th><th>差多少</th><th class="yc-bar-th">變化</th></tr></thead>
              <tbody>
                @for (c of cats(); track c.id) {
                  <tr>
                    <td><app-emoji [icon]="c.icon" /> {{ c.name }}</td>
                    <td>{{ c.a ? (c.a | twd) : '—' }}</td>
                    <td>{{ c.b ? (c.b | twd) : '—' }}</td>
                    <td [class.yc-up]="c.diff > 0" [class.yc-down]="c.diff < 0">{{ c.diff ? (c.diff | twd: true) : '—' }}</td>
                    <td>
                      <span class="yc-diverge" aria-hidden="true">
                        <span class="yc-diverge__side yc-diverge__side--down"><i [style.width.%]="c.down"></i></span>
                        <span class="yc-diverge__axis"></span>
                        <span class="yc-diverge__side"><i [style.width.%]="c.up"></i></span>
                      </span>
                      <small [class.yc-up]="c.diff > 0" [class.yc-down]="c.diff < 0">{{ c.rate === null ? (c.diff ? '新增' : '—') : pct(c.rate) }}</small>
                    </td>
                  </tr>
                }
              </tbody>
              <tfoot>
                <tr>
                  <th>合計</th><td>{{ catTotals().a | twd }}</td><td>{{ catTotals().b | twd }}</td>
                  <td [class.yc-up]="catTotals().diff > 0" [class.yc-down]="catTotals().diff < 0">{{ catTotals().diff | twd: true }}</td>
                  <td class="muted small">藍＝變少　橘＝變多</td>
                </tr>
              </tfoot>
            </table>
          </div>
          @if (partialNote()) { <p class="muted small">{{ partialNote() }}</p> }
        } @else {
          <p class="muted">這兩年都還沒有支出紀錄</p>
        }
      </section>
    }
  `,
})
export class YearsReport {
  /** 已經依帳本篩好的帳 */
  readonly list = input.required<Transaction[]>();
  readonly window = input.required<YearWindow>();
  /** 比較幾年：3、5，或 0 = 全部 */
  readonly range = input(0);
  readonly today = input.required<string>();
  readonly cutShort = input('');

  protected readonly metrics = METRICS;
  protected readonly ovH = OV_H;
  protected readonly metric = signal<YearMetric>('expense');
  protected readonly hover = signal<number | null>(null);
  protected readonly pct = pctText;

  protected readonly ytd = computed(() => this.window().mode === 'ytd');
  protected readonly rows = computed(() => yearRows(this.list(), this.window(), this.today()));
  protected readonly shownRows = computed(() => (this.range() ? this.rows().slice(0, this.range()) : this.rows()));
  protected readonly latest = computed(() => this.rows()[0]);
  private readonly years = computed(() => this.rows().map((r) => r.year));

  /** 要看的年份（B）與比較的年份（A）；資料變動時，選過的年份還在就保留 */
  protected readonly yearB = linkedSignal<number[], number>({
    source: this.years,
    computation: (ys, prev) => (prev && ys.includes(prev.value) ? prev.value : (ys[0] ?? 0)),
  });
  protected readonly yearA = linkedSignal<number[], number>({
    source: this.years,
    computation: (ys, prev) => (prev && ys.includes(prev.value) ? prev.value : (ys[1] ?? ys[0] ?? 0)),
  });

  protected readonly metricLabel = computed(() => METRICS.find((m) => m.id === this.metric())!.label);

  /** 範圍內「完整」的年份：全年要滿 12 個月；同期要從 1 月算到截止月 */
  protected readonly completeRows = computed(() => {
    const full = this.ytd() ? Number(this.window().cut.slice(0, 2)) : 12;
    return this.shownRows().filter((r) => r.months === full);
  });
  protected readonly avgExpense = computed(() => {
    const list = this.completeRows();
    return list.length ? list.reduce((s, r) => s + r.expense, 0) / list.length : 0;
  });
  protected readonly maxRow = computed(() => this.shownRows().reduce((m, r) => (r.expense > m.expense ? r : m)));
  protected readonly bestRow = computed(() => {
    const best = this.shownRows().reduce((m, r) => (r.balance > m.balance ? r : m));
    return best.balance > 0 ? best : null;
  });

  protected readonly yearBars = computed(() => {
    const metric = this.metric();
    const asc = [...this.shownRows()].reverse();
    const vals = asc.map((r) => r[metric]);
    const hi = Math.max(0, ...vals);
    const lo = Math.min(0, ...vals);
    const span = hi - lo || 1;
    const pad = 22;
    const inner = BAR_H - pad;
    const zero = Math.round(pad + (hi / span) * inner);
    const label = this.metricLabel();
    return {
      zero,
      bars: asc.map((r, i) => {
        const v = vals[i];
        const h = Math.max(v ? 3 : 0, Math.round((Math.abs(v) / span) * inner));
        const top = v >= 0 ? zero - h : zero;
        const text = twd.transform(v, metric === 'balance');
        return {
          year: r.year, value: v, top, h, text, part: this.partOf(r),
          labelTop: v >= 0 ? Math.max(0, top - 20) : Math.min(BAR_H - 18, top + h + 2),
          aria: `${r.year} 年${label} ${text}`,
        };
      }),
    };
  });

  protected readonly hoverMonth = computed(() => {
    const cols = this.overlay().cols;
    const h = this.hover();
    if (h !== null && h < cols.length) return h;
    const last = [...cols].reverse().find((c) => c.b !== null);
    return last ? last.i : cols.length - 1;
  });

  protected readonly overlay = computed(() => {
    const w = this.window();
    const metric = this.metric();
    const a = monthlySeries(this.list(), this.yearA(), metric, w, this.today());
    const b = monthlySeries(this.list(), this.yearB(), metric, w, this.today());
    const vals = [...a, ...b].filter((v): v is number => v !== null);
    const hi = Math.max(0, ...vals);
    const lo = Math.min(0, ...vals);
    const span = hi - lo || 1;
    const y = (v: number) => Math.round(OV_TOP + ((hi - v) / span) * (OV_H - OV_TOP - OV_BOTTOM));
    const x = (i: number) => Math.round(((i + 0.5) / b.length) * 1000);
    const pts = (arr: (number | null)[]) =>
      arr.map((v, i) => (v === null ? '' : `${x(i)},${y(v)}`)).filter(Boolean).join(' ');
    const fmt = (v: number | null) => (v === null ? '沒有資料' : twd.transform(v, metric === 'balance'));
    return {
      zero: y(0),
      aPts: pts(a),
      bPts: pts(b),
      cols: b.map((bv, i) => ({
        i, a: a[i], b: bv,
        aTop: a[i] === null ? null : y(a[i]!),
        bTop: bv === null ? null : y(bv),
        aria: `${this.monthName(i)}：${this.yearB()} 年 ${fmt(bv)}，${this.yearA()} 年 ${fmt(a[i])}`,
      })),
    };
  });

  protected readonly readout = computed(() => {
    const c = this.overlay().cols[this.hoverMonth()];
    if (!c) return '';
    const metric = this.metric();
    const fmt = (v: number) => twd.transform(v, metric === 'balance');
    const name = this.monthName(c.i);
    if (c.b === null) return `${name}：${this.yearB()} 年這個月沒有資料`;
    let text = `${name}：${this.yearB()} 年 ${fmt(c.b)}`;
    if (this.yearA() === this.yearB()) return text;
    if (c.a === null) return `${text}（${this.yearA()} 年這個月沒有資料）`;
    const d = c.b - c.a;
    text += `，${this.yearA()} 年 ${fmt(c.a)}，`;
    if (!d) return `${text}一樣`;
    text += `${d > 0 ? '多' : '少'} ${twd.transform(Math.abs(d))}`;
    if (metric !== 'balance' && c.a) text += `（${pctText(d / c.a)}）`;
    return text;
  });

  protected readonly cats = computed(() => {
    const list = compareCategories(this.list(), this.yearA(), this.yearB(), this.window());
    const max = Math.max(1, ...list.map((c) => Math.abs(c.diff)));
    return list.map((c) => ({
      ...c,
      up: c.diff > 0 ? (c.diff / max) * 100 : 0,
      down: c.diff < 0 ? (-c.diff / max) * 100 : 0,
    }));
  });
  protected readonly catTotals = computed(() => {
    const a = this.cats().reduce((s, c) => s + c.a, 0);
    const b = this.cats().reduce((s, c) => s + c.b, 0);
    return { a, b, diff: b - a };
  });
  protected readonly partialNote = computed(() => {
    const full = this.ytd() ? Number(this.window().cut.slice(0, 2)) : 12;
    const short = [this.yearA(), this.yearB()]
      .filter((y, i, arr) => arr.indexOf(y) === i)
      .map((y) => this.rows().find((r) => r.year === y))
      .filter((r): r is YearRow => !!r && r.months < full)
      .map((r) => `${r.year} 年只有 ${r.months} 個月`);
    return short.length ? `${short.join('、')}，金額會偏低。` : '';
  });

  protected pickYear(year: number): void {
    this.yearB.set(year);
    const prev = this.rows().find((r) => r.year === year - 1);
    this.yearA.set(prev ? prev.year : year);
  }

  protected changeText(n: number): string {
    return `${n > 0 ? '多' : n < 0 ? '少' : '一樣'}${n ? ' ' + Math.abs(Math.round(n * 100)) + '%' : ''}`;
  }

  protected partOf(r: YearRow): string {
    const full = this.ytd() ? Number(this.window().cut.slice(0, 2)) : 12;
    return r.months < full ? `${r.months} 個月` : '';
  }

  private monthName(i: number): string {
    const w = this.window();
    const cutMonth = Number(w.cut.slice(0, 2));
    const cutDay = Number(w.cut.slice(3));
    const last = new Date(2001, cutMonth, 0).getDate();
    return w.mode === 'ytd' && i + 1 === cutMonth && cutDay < last ? `${i + 1} 月（1–${cutDay} 日）` : `${i + 1} 月`;
  }
}
